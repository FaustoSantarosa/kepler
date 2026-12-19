// @file Reads src/, enforces the project rules, and writes docs/CODEMAP.generated.md.
//
//   node scripts/codemap.mjs --write   regenerate the map (npm run codemap)
//   node scripts/codemap.mjs --check   fail if the map is stale or a rule is broken (npm run check)
//   node scripts/codemap.mjs --json    print the map as JSON (used by scripts/devStatus.mjs)
//
// Rules enforced (see CONTRIBUTING.md):
//   1. Every .ts file starts with a `// @file <one-line purpose>` header.
//   2. Every function (exported or not) is named `<fileName>_<something>`.
//      Exported constants too. Exported types start with the file name in PascalCase.
//   3. Imports follow scripts/layers.json (layer -> allowed layers and packages).
//   4. Every file belongs to a layer; every layer folder has a README.md.
//   5. Files stay under maxLinesPerFile lines.
// No dependencies: plain Node.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const OUTPUT = join(ROOT, 'docs', 'CODEMAP.generated.md');
const RULES = JSON.parse(readFileSync(join(ROOT, 'scripts', 'layers.json'), 'utf8'));

function codemap_main() {
  const mode = process.argv.includes('--write') ? 'write' : 'check';
  const files = codemap_listFiles(SRC).map(codemap_readFile);
  const problems = [...codemap_checkLayers(files), ...files.flatMap(codemap_checkFile)];
  codemap_linkImportedBy(files);

  if (process.argv.includes('--json')) {
    // Machine-readable map for scripts/devStatus.mjs.
    const plain = files.map((f) => ({ ...f, absolutePath: undefined, layer: f.layer?.name ?? null }));
    console.log(JSON.stringify({ layers: RULES.layers, files: plain, problems }));
    return;
  }
  const markdown = codemap_render(files);

  if (mode === 'write') {
    writeFileSync(OUTPUT, markdown);
    console.log(`codemap: wrote ${relative(ROOT, OUTPUT)} (${files.length} files)`);
  } else {
    const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== markdown) problems.push(`${relative(ROOT, OUTPUT)} is out of date. Run: npm run codemap`);
  }

  if (problems.length > 0) {
    console.error(`codemap: ${problems.length} problem(s):\n` + problems.map((p) => `  - ${p}`).join('\n'));
    process.exit(1);
  }
  if (mode === 'check') console.log('codemap: all rules pass, map is up to date');
}

function codemap_listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return codemap_listFiles(path);
      return entry.name.endsWith('.ts') ? [path] : [];
    })
    .sort();
}

function codemap_readFile(absolutePath) {
  const raw = readFileSync(absolutePath, 'utf8').replace(/\r\n/g, '\n');
  const path = codemap_slash(relative(ROOT, absolutePath));
  const base = absolutePath.split(/[\\/]/).pop().replace(/(\.d)?\.ts$/, '');
  const code = codemap_stripComments(raw);
  const header = raw.match(/^\/\/ @file (.+)$/m);
  return {
    path,
    absolutePath,
    base,
    layer: codemap_layerOf(path),
    purpose: header && raw.startsWith('// @file ') ? header[1].trim() : null,
    lineCount: raw.split('\n').length,
    functions: codemap_matchAll(code, /\bfunction\s*\*?\s+([A-Za-z_$][\w$]*)/g).concat(
      codemap_matchAll(code, /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:function\b|\([^()]*\)\s*(?::[^=]+)?=>|[A-Za-z_$][\w$]*\s*=>)/g),
    ),
    exportedValues: codemap_matchAll(code, /\bexport\s+(?:async\s+)?(?:function\s*\*?|const|let|var)\s+([A-Za-z_$][\w$]*)/g),
    exportedTypes: codemap_matchAll(code, /\bexport\s+(?:interface|type|enum|class)\s+([A-Za-z_$][\w$]*)/g),
    imports: [...new Set(codemap_matchAll(code, /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g))].map(
      (spec) => codemap_resolveImport(absolutePath, spec),
    ),
    importedBy: [],
  };
}

function codemap_checkFile(file) {
  const problems = [];
  const where = file.path;
  const pascal = file.base[0].toUpperCase() + file.base.slice(1);

  if (!file.purpose) problems.push(`${where}: first line must be "// @file <one-line purpose>"`);
  if (!file.layer) problems.push(`${where}: not inside any layer folder listed in scripts/layers.json`);
  if (file.lineCount > RULES.maxLinesPerFile) problems.push(`${where}: ${file.lineCount} lines (max ${RULES.maxLinesPerFile}). Split it.`);

  for (const name of new Set([...file.functions, ...file.exportedValues])) {
    if (!name.startsWith(`${file.base}_`)) problems.push(`${where}: "${name}" must be named ${file.base}_...`);
  }
  for (const name of file.exportedTypes) {
    if (!name.startsWith(pascal)) problems.push(`${where}: exported type "${name}" must start with ${pascal}`);
  }
  for (const imported of file.imports) {
    problems.push(...codemap_checkImport(file, imported));
  }
  return problems;
}

function codemap_checkImport(file, imported) {
  if (!file.layer) return [];
  if (imported.kind === 'asset') return [];
  if (imported.kind === 'package') {
    const allowed = file.layer.packages.some((p) => p === imported.name || (p.endsWith('*') && imported.name.startsWith(p.slice(0, -1))));
    return allowed ? [] : [`${file.path}: layer "${file.layer.name}" may not use package "${imported.name}" (see scripts/layers.json)`];
  }
  if (!imported.exists) return [`${file.path}: imports missing file ${imported.name}`];
  const target = codemap_layerOf(imported.name);
  if (!target || target === file.layer || file.layer.mayImport.includes(target.name)) return [];
  return [`${file.path}: layer "${file.layer.name}" may not import "${target.name}" (${imported.name}). See scripts/layers.json`];
}

function codemap_checkLayers(files) {
  const problems = [];
  for (const layer of RULES.layers) {
    if (!existsSync(join(ROOT, layer.path, 'README.md'))) problems.push(`${layer.path}README.md is missing (every layer folder needs one)`);
    if (!files.some((f) => f.layer === layer)) problems.push(`layer "${layer.name}" has no files; remove it from scripts/layers.json or add code`);
  }
  return problems;
}

function codemap_linkImportedBy(files) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  for (const file of files) {
    for (const imported of file.imports) {
      if (imported.kind === 'file') byPath.get(imported.name)?.importedBy.push(file.path);
    }
  }
}

function codemap_render(files) {
  const lines = [
    '# Code map (generated)',
    '',
    '> **Do not edit by hand.** Produced by `npm run codemap` from the source code and `scripts/layers.json`.',
    '> `npm run check` fails when this file is out of date. For the explanation of *why* things are where they are, read [CODEMAP.md](CODEMAP.md).',
    '',
    '## Layers and what each may import',
    '',
    '| Layer | Folder | May import layers | May use packages | Purpose |',
    '|---|---|---|---|---|',
    ...RULES.layers.map(
      (l) => `| ${l.name} | \`${l.path}\` | ${l.mayImport.join(', ') || '—'} | ${l.packages.join(', ') || '—'} | ${l.purpose} |`,
    ),
    '',
    '## File dependency graph',
    '',
    'Arrows point from a file to the file it imports.',
    '',
    '```mermaid',
    'flowchart LR',
    ...RULES.layers.flatMap((layer) => {
      const inLayer = files.filter((f) => f.layer === layer && !f.path.endsWith('.d.ts'));
      if (inLayer.length === 0) return [];
      return [`  subgraph ${codemap_nodeId(layer.name)}["${layer.name}"]`, ...inLayer.map((f) => `    ${codemap_nodeId(f.path)}["${f.base}"]`), '  end'];
    }),
    ...files.flatMap((f) => f.imports.filter((i) => i.kind === 'file').map((i) => `  ${codemap_nodeId(f.path)} --> ${codemap_nodeId(i.name)}`)),
    '```',
    '',
    '## Files',
    '',
  ];

  for (const file of files) {
    const fileImports = file.imports.filter((i) => i.kind === 'file').map((i) => codemap_link(i.name));
    const packages = file.imports.filter((i) => i.kind === 'package').map((i) => `\`${i.name}\``);
    lines.push(
      `### ${codemap_link(file.path)}`,
      '',
      file.purpose ?? '_(missing @file header)_',
      '',
      `- **Layer:** ${file.layer?.name ?? '_none_'}`,
      `- **Exports:** ${[...file.exportedValues, ...file.exportedTypes].map((n) => `\`${n}\``).join(', ') || '—'}`,
      `- **Imports:** ${[...fileImports, ...packages].join(', ') || '—'}`,
      `- **Imported by:** ${file.importedBy.map(codemap_link).join(', ') || '—'}`,
      '',
    );
  }
  return lines.join('\n');
}

function codemap_resolveImport(fromAbsolute, spec) {
  if (!spec.startsWith('.')) {
    const parts = spec.split('/');
    return { kind: 'package', name: spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0] };
  }
  const target = resolve(dirname(fromAbsolute), spec);
  if (/\.(css|svg|png|jpe?g|json|glsl)$/.test(spec)) return { kind: 'asset', name: spec };
  for (const candidate of [target, `${target}.ts`, `${target}.d.ts`, join(target, 'index.ts')]) {
    if (existsSync(candidate) && candidate.endsWith('.ts')) return { kind: 'file', name: codemap_slash(relative(ROOT, candidate)), exists: true };
  }
  return { kind: 'file', name: codemap_slash(relative(ROOT, target)), exists: false };
}

function codemap_layerOf(path) {
  return RULES.layers.filter((l) => path.startsWith(l.path)).sort((a, b) => b.path.length - a.path.length)[0] ?? null;
}

/** Removes comments so they are not mistaken for code. Keeps `://` inside strings (e.g. URLs). */
function codemap_stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
}

function codemap_matchAll(text, regex) {
  return [...text.matchAll(regex)].map((m) => m[1]);
}

function codemap_link(path) {
  return `[${path}](../${path})`;
}

function codemap_nodeId(text) {
  return text.replace(/[^A-Za-z0-9]/g, '_');
}

function codemap_slash(path) {
  return path.replace(/\\/g, '/');
}

codemap_main();
