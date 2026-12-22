// @file Reads a story graph without rolling it: which facts each node sets and reads, the connections between nodes,
// the problems (bad expressions, facts read before any node sets them), and many-seed sweeps of the rolled outcomes.
import { storyEngine_run } from './storyEngine';
import type { StoryEngineForce } from './storyEngine';
import { storyExpr_isEntity, storyExpr_parse, storyExpr_reads } from './storyExpr';
import type { StoryTypesConfig, StoryTypesNode, StoryTypesValue, StoryTypesWorld } from './storyTypes';

export interface StoryGraphEdge {
  from: string;
  to: string;
  /** The fact that links them, or "creates <type>" for a spawn. */
  label: string;
  spawn: boolean;
}

export interface StoryGraphSweep {
  runs: number;
  /** node → outcome → how many times (over every seed and entity). */
  outcomes: Record<string, Record<string, number>>;
  /** fact → numbers seen (min, max, sum, n) over every entity of every seed. */
  numbers: Record<string, { min: number; max: number; sum: number; n: number }>;
  errors: string[];
}

function storyGraph_strip(key: string): string {
  const dot = key.indexOf('.');
  return dot < 0 ? key : key.slice(dot + 1);
}

/** Facts a node sets (prefixes like "game." removed). */
export function storyGraph_sets(node: StoryTypesNode): string[] {
  const out = new Set<string>();
  if (node.kind === 'choice' || node.kind === 'pick') out.add(storyGraph_strip(node.fact || node.key));
  for (const key of Object.keys(node.sets ?? {})) out.add(storyGraph_strip(key));
  for (const option of node.options ?? []) for (const key of Object.keys(option.sets ?? {})) out.add(storyGraph_strip(key));
  for (const key of Object.keys(node.provides ?? {})) out.add(key);
  if (node.kind === 'spawn') { out.add('index'); out.add('count'); }
  return [...out];
}

/** Every expression of a node, with where it sits (for error messages). */
export function storyGraph_expressions(node: StoryTypesNode): { where: string; text: string }[] {
  const list: { where: string; text: string }[] = [];
  const storyGraph_value = (where: string, v: StoryTypesValue | undefined) => {
    if (typeof v === 'string' && v.startsWith('=')) list.push({ where, text: v.slice(1) });
  };
  if (node.when) list.push({ where: 'when', text: node.when });
  if (node.where) list.push({ where: 'where', text: node.where });
  if (node.weight) list.push({ where: 'weight', text: node.weight });
  storyGraph_value('count', node.count);
  storyGraph_value('chance', node.chance);
  for (const [k, v] of Object.entries(node.sets ?? {})) storyGraph_value(`sets.${k}`, v);
  for (const o of node.options ?? []) {
    if (o.when) list.push({ where: `${o.key}.when`, text: o.when });
    storyGraph_value(`${o.key}.weight`, o.weight);
    for (const [k, v] of Object.entries(o.sets ?? {})) storyGraph_value(`${o.key}.${k}`, v);
  }
  return list;
}

/** Facts a node reads (that some node must set). */
export function storyGraph_reads(node: StoryTypesNode): string[] {
  const out = new Set<string>();
  for (const e of storyGraph_expressions(node)) {
    try {
      for (const name of storyExpr_reads(e.text)) out.add(name);
    } catch {
      // reported by storyGraph_problems
    }
  }
  return [...out];
}

/** Connections: a node that sets a fact → each later node that reads it; a spawn → the first node of the new type. */
export function storyGraph_edges(config: StoryTypesConfig): StoryGraphEdge[] {
  const edges: StoryGraphEdge[] = [];
  const nodes = config.nodes;
  nodes.forEach((node, j) => {
    for (const fact of storyGraph_reads(node)) {
      for (let i = j - 1; i >= 0; i--) {
        if (storyGraph_sets(nodes[i]).includes(fact)) edges.push({ from: nodes[i].key, to: node.key, label: fact, spawn: false });
      }
    }
    if ((node.kind === 'spawn' || node.kind === 'world') && node.creates) {
      const first = nodes.slice(j + 1).find((n) => n.scope === node.creates || (n.scope === 'body' && (node.creates === 'planet' || node.creates === 'moon')));
      if (first) edges.push({ from: node.key, to: first.key, label: `creates ${node.creates}`, spawn: true });
    }
  });
  // One line per pair of nodes, labels joined.
  const merged = new Map<string, StoryGraphEdge>();
  for (const e of edges) {
    const id = `${e.from}>${e.to}`;
    const old = merged.get(id);
    if (old) old.label = `${old.label}, ${e.label}`;
    else merged.set(id, { ...e });
  }
  return [...merged.values()];
}

/** Problems per node key: bad syntax, facts read before any node sets them, unknown stage or scope, repeated keys. */
export function storyGraph_problems(config: StoryTypesConfig): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const storyGraph_add = (key: string, text: string) => (out[key] ??= []).push(text);
  const seen = new Set<string>();
  const set = new Set<string>(['index', 'count', 'seed', 'difficulty']);
  const types = new Set<string>(['game', 'body']);
  const stages = new Set(config.stages.map((s) => s.key));
  for (const node of config.nodes) {
    if (seen.has(node.key)) storyGraph_add(node.key, `key "${node.key}" is used twice`);
    seen.add(node.key);
    if (!stages.has(node.stage)) storyGraph_add(node.key, `unknown stage "${node.stage}"`);
    if (!types.has(node.scope)) storyGraph_add(node.key, `no node before creates "${node.scope}"`);
    for (const e of storyGraph_expressions(node)) {
      try {
        storyExpr_parse(e.text);
      } catch (err) {
        storyGraph_add(node.key, `${e.where}: ${(err as Error).message}`);
      }
    }
    // A value node's sets run in order, so it may read what it set a line before.
    const own = node.kind === 'value' ? storyGraph_sets(node) : [];
    for (const fact of storyGraph_reads(node)) if (!set.has(fact) && !own.includes(fact)) storyGraph_add(node.key, `reads "${fact}" before any node sets it`);
    for (const fact of storyGraph_sets(node)) set.add(fact);
    if ((node.kind === 'spawn' || node.kind === 'world') && node.creates) {
      types.add(node.creates);
      if (node.creates === 'planet' || node.creates === 'moon') types.add('body');
    }
  }
  return out;
}

/** Rolls many seeds and counts outcomes per node and the spread of every number fact. */
export function storyGraph_sweep(config: StoryTypesConfig, world: (seed: number) => StoryTypesWorld, firstSeed: number, runs: number, difficulty: number, force: StoryEngineForce = {}): StoryGraphSweep {
  const sweep: StoryGraphSweep = { runs, outcomes: {}, numbers: {}, errors: [] };
  for (let s = 0; s < runs; s++) {
    const run = storyEngine_run(config, world(firstSeed + s), firstSeed + s, difficulty, force);
    for (const step of run.steps) {
      const counts = (sweep.outcomes[step.node] ??= {});
      const outcome = step.outcome.startsWith('+') || step.outcome === 'set' || step.outcome === 'skip' || step.outcome === 'off' || step.outcome === 'none' || step.outcome === 'error'
        ? step.outcome
        : config.nodes.find((n) => n.key === step.node)?.kind === 'pick' ? 'picked' : step.outcome;
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    }
    for (const entity of run.entities) {
      for (const [fact, value] of Object.entries(entity.facts)) {
        if (typeof value !== 'number' || storyExpr_isEntity(value)) continue;
        const key = `${entity.type}.${fact}`;
        const n = (sweep.numbers[key] ??= { min: value, max: value, sum: 0, n: 0 });
        n.min = Math.min(n.min, value);
        n.max = Math.max(n.max, value);
        n.sum += value;
        n.n++;
      }
    }
    if (run.errors.length && sweep.errors.length < 20) sweep.errors.push(`seed ${firstSeed + s}: ${run.errors[0]}`);
  }
  return sweep;
}
