// @file Builds dev/status.html: what is live vs on GitHub vs local, rule health, tasks, project graph, files.
//
//   npm run status      (also runs automatically after every commit, via .githooks/post-commit)
//
// Reads: git, the live server's /version.json, scripts/codemap.mjs --json, dev/TASKS.md, dev/settings.json.
// Writes only inside dev/ (ignored by git). Open dev/status.html directly in a browser; no server needed.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEV = join(ROOT, 'dev');
const SETTINGS_FILE = join(DEV, 'settings.json');
const TASKS_FILE = join(DEV, 'TASKS.md');
const OUTPUT = join(DEV, 'status.html');

async function devStatus_main() {
  mkdirSync(DEV, { recursive: true });
  const settings = devStatus_settings();
  const fetchRemote = !process.argv.includes('--no-fetch');
  if (fetchRemote) devStatus_git('fetch -q origin', 20000);

  const data = {
    generatedAt: new Date().toLocaleString(),
    liveUrl: settings.liveUrl,
    live: await devStatus_live(settings.liveUrl),
    github: devStatus_git('rev-parse --short origin/main') || 'unknown',
    local: devStatus_git('rev-parse --short HEAD') || 'none',
    notPushed: devStatus_commits('origin/main..HEAD'),
    notPulled: devStatus_commits('HEAD..origin/main'),
    uncommitted: (devStatus_git('status --porcelain') || '').split('\n').filter(Boolean),
    recent: devStatus_commits('-12 HEAD'),
    typesOk: spawnSync('npx tsc --noEmit', { cwd: ROOT, shell: true }).status === 0,
    map: JSON.parse(spawnSync('node', ['scripts/codemap.mjs', '--json'], { cwd: ROOT }).stdout.toString()),
    tasks: existsSync(TASKS_FILE) ? readFileSync(TASKS_FILE, 'utf8') : '_No dev/TASKS.md yet._',
  };
  writeFileSync(OUTPUT, devStatus_html(data));
  if (!process.argv.includes('--quiet')) console.log(`status: wrote ${OUTPUT}`);
}

function devStatus_settings() {
  if (!existsSync(SETTINGS_FILE)) writeFileSync(SETTINGS_FILE, JSON.stringify({ liveUrl: '' }, null, 2) + '\n');
  return JSON.parse(readFileSync(SETTINGS_FILE, 'utf8'));
}

async function devStatus_live(liveUrl) {
  if (!liveUrl) return { state: 'no liveUrl in dev/settings.json' };
  try {
    const response = await fetch(`${liveUrl}/version.json`, { signal: AbortSignal.timeout(8000) });
    const info = await response.json();
    return { state: 'up', commit: info.commit, startedAt: info.startedAt };
  } catch (error) {
    const asleep = error?.name === 'TimeoutError';
    return { state: asleep ? 'not answering (asleep? open the game to wake it)' : 'does not report its version (old deploy?)' };
  }
}

function devStatus_commits(range) {
  const out = devStatus_git(`log ${range} --format=%h%x09%cr%x09%s`) || '';
  return out.split('\n').filter(Boolean).map((line) => {
    const [hash, when, subject] = line.split('\t');
    return { hash, when, subject };
  });
}

function devStatus_git(args, timeout = 10000) {
  try {
    return execSync(`git ${args}`, { cwd: ROOT, timeout, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
}

function devStatus_verdict(d) {
  const lines = [];
  if (d.live.state !== 'up') lines.push(['warn', `Live game ${d.live.state}.`]);
  else if (d.live.commit === d.github) lines.push(['ok', `Live game runs ${d.github}, same as GitHub.`]);
  else lines.push(['warn', `Live runs ${d.live.commit} but GitHub has ${d.github}: deploy in progress or failed (check Render).`]);
  if (d.notPushed.length) lines.push(['info', `${d.notPushed.length} local commit(s) not pushed: not live yet.`]);
  if (d.uncommitted.length) lines.push(['info', `${d.uncommitted.length} file(s) changed and not committed.`]);
  if (!d.typesOk || d.map.problems.length) lines.push(['bad', `npm run check would fail: ${d.typesOk ? '' : 'type errors; '}${d.map.problems.length} rule problem(s).`]);
  if (lines.every(([kind]) => kind === 'ok')) lines.push(['ok', 'Everything committed, pushed and live.']);
  return lines;
}

function devStatus_html(d) {
  const e = devStatus_escape;
  const verdict = devStatus_verdict(d).map(([kind, text]) => `<li class="${kind}">${e(text)}</li>`).join('');
  const commitList = (list, empty) =>
    list.length ? `<ul class="commits">${list.map((c) => `<li><code>${e(c.hash)}</code> ${e(c.subject)} <span>${e(c.when)}</span></li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`;
  const fileRows = d.map.files
    .map((f) => `<tr><td><a href="../${e(f.path)}">${e(f.path.replace('src/', ''))}</a></td><td>${e(f.layer ?? '')}</td><td class="num">${f.lineCount}</td><td class="num">${f.importedBy.length}</td><td>${e(f.purpose ?? '')}</td></tr>`)
    .join('');
  const problems = d.map.problems.length ? `<ul class="problems">${d.map.problems.map((p) => `<li>${e(p)}</li>`).join('')}</ul>` : '';
  const liveLink = d.liveUrl ? `<a href="${e(d.liveUrl)}">${e(d.liveUrl)}</a> · <a href="${e(d.liveUrl)}/?solo">?solo</a>` : 'set liveUrl in dev/settings.json';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Kepler · dev status</title>
<style>
body{margin:0;padding:24px;background:#0b1026;color:#e8ecff;font:14px/1.45 system-ui,sans-serif}
h1{margin:0 0 4px}h2{margin:28px 0 10px;font-size:17px;border-bottom:1px solid #2a3366;padding-bottom:4px}
a{color:#9fb4ff}code{background:#161e48;padding:1px 5px;border-radius:4px}.muted,.commits span{opacity:.6}
.boxes{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}.box{background:#161e48;border-radius:10px;padding:12px 14px}
.box b{display:block;font-size:12px;letter-spacing:.08em;opacity:.7}.box .big{font:600 22px ui-monospace,monospace;margin:4px 0}
.verdict{list-style:none;padding:0;margin:14px 0 0}.verdict li{padding:6px 10px;border-radius:6px;margin-bottom:6px}
.ok{background:#1f5133}.warn{background:#6b5314}.info{background:#24346e}.bad,.problems li{background:#6e2430}.problems{list-style:none;padding:0}.problems li{padding:4px 8px;border-radius:4px;margin:3px 0}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:24px}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:4px 8px;border-bottom:1px solid #1d2552;vertical-align:top}
.num{text-align:right;font-variant-numeric:tabular-nums}.tasks h3{margin:14px 0 4px;font-size:15px}.tasks ul{margin:0;padding-left:20px}.tasks li.done{opacity:.5;text-decoration:line-through}
.mermaid{background:#f4f6ff;border-radius:10px;padding:10px;overflow:auto}
</style></head><body>
<h1>Kepler · dev status</h1><div class="muted">Generated ${e(d.generatedAt)} by <code>npm run status</code> (also after every commit). Live box re-checks when you open this page.</div>
<div class="boxes">
 <div class="box"><b>LIVE (online now)</b><div class="big" id="liveCommit">${e(d.live.commit ?? '—')}</div><div id="liveState" class="muted">${e(d.live.state === 'up' ? `running since ${new Date(d.live.startedAt).toLocaleString()}` : d.live.state)}</div><div>${liveLink}</div></div>
 <div class="box"><b>GITHUB (main)</b><div class="big">${e(d.github)}</div><div class="muted">${d.notPulled.length ? `${d.notPulled.length} commit(s) not in this folder!` : 'pushing here = deploying'}</div></div>
 <div class="box"><b>THIS COMPUTER</b><div class="big">${e(d.local)}</div><div class="muted">${d.notPushed.length} not pushed · ${d.uncommitted.length} uncommitted</div><div><a href="http://localhost:8787">localhost:8787</a> · <a href="http://localhost:8787/?solo">?solo</a></div></div>
</div>
<ul class="verdict">${verdict}</ul>${problems}

<div class="cols">
 <section><h2>Tasks <span class="muted">(dev/TASKS.md)</span></h2><div class="tasks">${devStatus_markdown(d.tasks)}</div></section>
 <section><h2>Not live yet</h2>${commitList(d.notPushed, 'No local commits waiting.')}
  ${d.uncommitted.length ? `<p>Uncommitted:</p><ul>${d.uncommitted.map((u) => `<li><code>${e(u)}</code></li>`).join('')}</ul>` : ''}
  <h2>Recent commits</h2>${commitList(d.recent, 'none')}</section>
</div>

<h2>Layers</h2><pre class="mermaid">${e(devStatus_layerGraph(d.map))}</pre>
<h2>Files and dependencies</h2><pre class="mermaid">${e(devStatus_fileGraph(d.map))}</pre>
<h2>Files</h2><table><tr><th>File</th><th>Layer</th><th class="num">Lines</th><th class="num">Used by</th><th>Purpose</th></tr>${fileRows}</table>

<h2>Docs</h2><p><a href="../README.md">README</a> · <a href="../docs/CODEMAP.md">CODEMAP</a> · <a href="../docs/CODEMAP.generated.md">CODEMAP.generated</a> · <a href="../docs/TESTING.md">TESTING</a> · <a href="../CONTRIBUTING.md">CONTRIBUTING</a> · <a href="../docs/GLOSSARY.md">GLOSSARY</a> · <a href="../docs/decisions/">decisions/</a></p>

<script>${devStatus_mermaidLibrary()}</script>
<script>
if (window.mermaid) mermaid.initialize({ startOnLoad: true, theme: 'default', flowchart: { useMaxWidth: true } });
const liveUrl = ${JSON.stringify(d.liveUrl)};
if (liveUrl) fetch(liveUrl + '/version.json', { cache: 'no-store' }).then(r => r.json()).then(v => {
  document.getElementById('liveCommit').textContent = v.commit;
  const same = v.commit === ${JSON.stringify(d.github)} ? ' · same as GitHub' : ' · differs from GitHub ${e(d.github)}';
  document.getElementById('liveState').textContent = 'checked just now: running since ' + new Date(v.startedAt).toLocaleString() + same;
}).catch(() => {});
</script></body></html>
`;
}

function devStatus_layerGraph(map) {
  const id = (name) => name.replace(/[^A-Za-z0-9]/g, '_');
  const lines = ['flowchart TD'];
  for (const layer of map.layers) {
    const count = map.files.filter((f) => f.layer === layer.name).length;
    lines.push(`  ${id(layer.name)}["${layer.name} (${count} files)"]`);
    for (const target of layer.mayImport) lines.push(`  ${id(layer.name)} --> ${id(target)}`);
  }
  return lines.join('\n');
}

function devStatus_fileGraph(map) {
  const id = (path) => path.replace(/[^A-Za-z0-9]/g, '_');
  const lines = ['flowchart LR'];
  for (const layer of map.layers) {
    const files = map.files.filter((f) => f.layer === layer.name && !f.path.endsWith('.d.ts'));
    if (!files.length) continue;
    lines.push(`  subgraph ${id(layer.name)}["${layer.name}"]`, ...files.map((f) => `    ${id(f.path)}["${f.base}"]`), '  end');
  }
  for (const f of map.files) for (const i of f.imports) if (i.kind === 'file') lines.push(`  ${id(f.path)} --> ${id(i.name)}`);
  return lines.join('\n');
}

/** The graph library, inlined so the page works when opened straight from disk, offline, in any browser. */
function devStatus_mermaidLibrary() {
  const path = join(ROOT, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');
  return existsSync(path) ? readFileSync(path, 'utf8').replace(/<\/script/gi, '<\\/script') : '';
}

/** Tiny markdown: ## / ### headings, "- [ ]" / "- [x]" / "-" items, plain paragraphs. */
function devStatus_markdown(text) {
  const e = devStatus_escape;
  const out = [];
  let inList = false;
  const closeList = () => inList && (out.push('</ul>'), (inList = false));
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const item = line.match(/^\s*- (\[( |x)\] )?(.*)$/i);
    if (item) {
      if (!inList) out.push('<ul>'), (inList = true);
      const done = item[2]?.toLowerCase() === 'x';
      out.push(`<li class="${done ? 'done' : ''}">${item[1] ? (done ? '☑ ' : '☐ ') : ''}${e(item[3])}</li>`);
      continue;
    }
    closeList();
    if (/^#{1,3} /.test(line)) out.push(`<h3>${e(line.replace(/^#+ /, ''))}</h3>`);
    else if (line) out.push(`<p>${e(line)}</p>`);
  }
  closeList();
  return out.join('');
}

function devStatus_escape(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

devStatus_main();
