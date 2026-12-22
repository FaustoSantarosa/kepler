// @file Rolls a story graph for a seed and a difficulty: every node in list order, once per entity of its scope.
//
// The world the game generated enters first (StoryTypesWorld: suns, planets, moons with their facts, the landing
// planet); `world` nodes roll nothing. Deterministic: each node rolls its own dice (seed, node key, entity id, call
// count), so turning a node off or adding one changes only what depends on it. Integers only. Pure: no DOM, no game
// state; the game reads the result (gameStoryPlan).
import { random_range } from '../../shared/random';
import type { StoryExprScope } from './storyExpr';
import { storyExpr_eval, storyExpr_parse, storyExpr_truthy } from './storyExpr';
import type { StoryTypesConfig, StoryTypesEntity, StoryTypesFact, StoryTypesNode, StoryTypesRun, StoryTypesStep, StoryTypesValue, StoryTypesWorld } from './storyTypes';

/** Random purpose of the story graph's dice (gameRandom_PURPOSE.storyGraph). */
const storyEngine_PURPOSE = 40;
/** Runaway guard: a graph that spawns more than this stops spawning. */
const storyEngine_MAX_ENTITIES = 3000;
const storyEngine_SYLLABLES = ['ka', 'ri', 'to', 'ne', 'lu', 'ma', 'zo', 'xi', 've', 'ra', 'an', 'ul', 'te', 'os', 'mi', 'dar', 'kep', 'ler', 'sa', 'go'];

/** Options forced by the lab: node key → option key (picked whenever that option's `when` allows it). */
export type StoryEngineForce = Record<string, string>;

export function storyEngine_run(config: StoryTypesConfig, world: StoryTypesWorld, seed: number, difficulty: number, force: StoryEngineForce = {}): StoryTypesRun {
  const game: StoryTypesEntity = { id: 0, type: 'game', parent: null, target: null, facts: { seed, difficulty } };
  const run: StoryTypesRun = { seed, difficulty, entities: [game], game, steps: [], errors: [] };
  storyEngine_world(run, world);
  for (const node of config.nodes) {
    const salt = storyEngine_hash(node.key);
    const scoped = run.entities.filter((e) => storyEngine_inScope(e, node.scope));
    for (const entity of scoped) {
      const step: StoryTypesStep = { node: node.key, entity: entity.id, outcome: '' };
      try {
        step.outcome = storyEngine_step(run, node, entity, salt, force, step);
      } catch (err) {
        step.outcome = 'error';
        step.error = (err as Error).message;
        run.errors.push(`${node.key} (${storyEngine_label(entity)}): ${step.error}`);
      }
      run.steps.push(step);
    }
  }
  return run;
}

/** The game's world as the run's first entities (ids 1…), and the game facts it gives. */
function storyEngine_world(run: StoryTypesRun, world: StoryTypesWorld): void {
  const made: StoryTypesEntity[] = [];
  for (const w of world.entities) {
    const entity: StoryTypesEntity = { id: run.entities.length, type: w.type, parent: made[w.parent] ?? run.game, target: null, facts: { ...w.facts } };
    run.entities.push(entity);
    made.push(entity);
  }
  for (const [key, value] of Object.entries(world.game)) run.game.facts[key] = typeof value === 'object' ? made[value.entity] ?? null : value;
}

/** Whether an entity belongs to a node scope ("body" = planet or moon). */
export function storyEngine_inScope(entity: StoryTypesEntity, scope: string): boolean {
  return entity.type === scope || (scope === 'body' && (entity.type === 'planet' || entity.type === 'moon'));
}

/** A short readable name for an entity: its `name` fact, else type #id. */
export function storyEngine_label(entity: StoryTypesEntity): string {
  const name = entity.facts.name;
  return typeof name === 'string' && name ? `${name} (${entity.type})` : entity.type === 'game' ? 'game' : `${entity.type} #${entity.id}`;
}

function storyEngine_step(run: StoryTypesRun, node: StoryTypesNode, entity: StoryTypesEntity, salt: number, force: StoryEngineForce, step: StoryTypesStep): string {
  if (node.kind === 'world') return 'world';
  if (!node.enabled) return 'off';
  let calls = 0;
  const storyEngine_roll = (min: number, max: number): number => random_range(min, max, run.seed, salt, entity.id * 4096 + ++calls, storyEngine_PURPOSE);
  const scope = storyEngine_scope(run, entity, null, storyEngine_roll);
  const storyEngine_test = (text: string | undefined, target: StoryTypesEntity | null = null): boolean =>
    !text || storyExpr_truthy(storyExpr_eval(storyExpr_parse(text), target ? storyEngine_scope(run, entity, target, storyEngine_roll) : scope));
  if (!storyEngine_test(node.when)) return 'skip';

  if (node.kind === 'value') {
    storyEngine_apply(run, entity, node.sets, scope);
    return 'set';
  }
  if (node.kind === 'choice') {
    const weights: Record<string, number> = {};
    let total = 0;
    for (const option of node.options ?? []) {
      if (!storyEngine_test(option.when)) continue;
      const weight = Math.max(0, Math.floor(storyEngine_number(storyEngine_value(option.weight, scope))));
      if (weight > 0) weights[option.key] = weight;
      total += weight;
    }
    step.weights = weights;
    const forced = force[node.key];
    let chosen = forced && forced in weights ? forced : '';
    if (!chosen) {
      if (total <= 0) return 'none';
      let r = storyEngine_roll(0, total - 1);
      for (const [key, weight] of Object.entries(weights)) {
        if (r < weight) { chosen = key; break; }
        r -= weight;
      }
    }
    const option = (node.options ?? []).find((o) => o.key === chosen);
    storyEngine_assign(run, entity, node.fact || node.key, chosen);
    storyEngine_apply(run, entity, option?.sets, scope);
    return chosen;
  }
  if (node.kind === 'spawn') {
    const type = node.creates || 'thing';
    const made: StoryTypesEntity[] = [];
    const storyEngine_make = (target: StoryTypesEntity | null): void => {
      if (run.entities.length >= storyEngine_MAX_ENTITIES) throw new Error('too many entities (runaway spawn?)');
      if (node.chance !== undefined && storyEngine_roll(0, 99) >= storyEngine_number(storyEngine_value(node.chance, scope))) return;
      const child: StoryTypesEntity = { id: run.entities.length, type, parent: entity, target, facts: { index: made.length } };
      run.entities.push(child);
      made.push(child);
    };
    if (node.forEach) {
      for (const candidate of run.entities.filter((e) => storyEngine_inScope(e, node.forEach ?? '') && e !== entity)) {
        if (storyEngine_test(node.where, candidate)) storyEngine_make(candidate);
      }
    } else {
      const n = Math.max(0, Math.floor(storyEngine_number(storyEngine_value(node.count ?? 1, scope))));
      for (let i = 0; i < n; i++) storyEngine_make(null);
    }
    for (const child of made) child.facts.count = made.length;
    return `+${made.length}`;
  }
  // pick
  const candidates = run.entities.filter((e) => storyEngine_inScope(e, node.from ?? '') && storyEngine_test(node.where, e));
  const weights = candidates.map((c) => (node.weight ? Math.max(0, storyEngine_number(storyExpr_eval(storyExpr_parse(node.weight), storyEngine_scope(run, entity, c, storyEngine_roll)))) : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    storyEngine_assign(run, entity, node.fact || node.key, null);
    return 'none';
  }
  let r = storyEngine_roll(0, total - 1);
  let index = 0;
  while (r >= weights[index]) r -= weights[index++];
  storyEngine_assign(run, entity, node.fact || node.key, candidates[index]);
  return storyEngine_label(candidates[index]);
}

function storyEngine_scope(run: StoryTypesRun, entity: StoryTypesEntity, target: StoryTypesEntity | null, roll: (min: number, max: number) => number): StoryExprScope {
  const star = run.entities.find((e) => e.type === 'star') ?? null;
  return {
    name: (name) => {
      switch (name) {
        case 'self': return entity;
        case 'game': return run.game;
        case 'parent': return entity.parent;
        case 'target': return target ?? entity.target;
        case 'star': return star;
        case 'seed': return run.seed;
        case 'difficulty': return run.difficulty;
      }
      return storyEngine_member(entity, name);
    },
    member: storyEngine_member,
    roll,
    makeName: () => {
      let text = '';
      const parts = roll(2, 3);
      for (let i = 0; i < parts; i++) text += storyEngine_SYLLABLES[roll(0, storyEngine_SYLLABLES.length - 1)];
      return text[0].toUpperCase() + text.slice(1);
    },
  };
}

function storyEngine_member(entity: StoryTypesEntity, name: string): StoryTypesFact {
  if (name === 'parent') return entity.parent;
  if (name === 'target') return entity.target;
  if (name === 'id') return entity.id;
  if (name === 'type' || name === 'kind') return entity.type;
  return entity.facts[name] ?? null;
}

function storyEngine_value(value: StoryTypesValue, scope: StoryExprScope): StoryTypesFact {
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) return scope.roll(value[0], value[1]);
  if (value.startsWith('=')) return storyExpr_eval(storyExpr_parse(value.slice(1)), scope);
  return value;
}

function storyEngine_number(value: StoryTypesFact): number {
  return typeof value === 'number' ? value : value === null ? 0 : 1;
}

/** Sets facts in order (each sees the ones before). "game.x" sets the game's, "parent.x" the parent's. */
function storyEngine_apply(run: StoryTypesRun, entity: StoryTypesEntity, sets: Record<string, StoryTypesValue> | undefined, scope: StoryExprScope): void {
  for (const [key, value] of Object.entries(sets ?? {})) storyEngine_assign(run, entity, key, storyEngine_value(value, scope));
}

function storyEngine_assign(run: StoryTypesRun, entity: StoryTypesEntity, key: string, value: StoryTypesFact): void {
  const dot = key.indexOf('.');
  if (dot < 0) { entity.facts[key] = value; return; }
  const where = key.slice(0, dot);
  const owner = where === 'game' ? run.game : where === 'parent' ? entity.parent : where === 'target' ? entity.target : null;
  if (!owner) throw new Error(`cannot set ${key}: no ${where}`);
  owner.facts[key.slice(dot + 1)] = value;
}

/** A small stable number from a node key (its dice stream). */
export function storyEngine_hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h & 0x7fffffff;
}
