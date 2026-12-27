// @file What the entered CB's biota cost to draw: each instanced kind's triangles and draw calls per instance, how many there are, how many are drawn now, against one triangle budget.
//
// Three kinds of instancing feed it (decision 0043):
// - field: built once per CB, never moves (grass; later plants). Split into chunks on the sphere, chunks behind the
//   horizon are left out of the drawn range (renderGrass).
// - batch: things lying in the world (rocks, animals, items), one instanced batch per type, rewritten when one moves;
//   instances behind the horizon are left out (renderBatches).
// - swarm: the CB's one insect kind, one instance per swarm, only near the viewer (renderSwarms).
// Looks only, per browser: never read into the game. The budget is the game's planning number (gameBiotaCost_BUDGET:
// how full a CB may start), not a limit drawing obeys: nothing seen is ever thinned out for it.
import type * as THREE from 'three';

export type RenderBiotaFamily = 'field' | 'batch' | 'swarm';

export interface RenderBiotaKind {
  /** E.g. "grass:2", "batch:rock3", "swarm". */
  key: string;
  family: RenderBiotaFamily;
  /** Per instance: triangles drawn and draw calls (mesh parts / material groups; all grass kinds share theirs, on the first). Far tufts, drawn simpler, count as full. */
  triangles: number;
  draws: number;
  /** Also drawn into a shadow map (near ones only for grass). */
  shadow: boolean;
  /** Instances on the CB, and drawn the last frame (after horizon culling). */
  total: number;
  drawn: number;
}

const kinds = new Map<string, RenderBiotaKind>();
/** The most biota triangles drawn in one frame since the CB was entered. */
let peak = 0;

/** Triangles one draw of the geometry makes (indexed or not). */
export function renderBiota_triangles(geometry: THREE.BufferGeometry): number {
  const count = geometry.index ? geometry.index.count : (geometry.getAttribute('position')?.count ?? 0);
  return Math.floor(count / 3);
}

/** Draw calls one instance of the geometry takes with this material (an array = one per group). */
export function renderBiota_draws(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): number {
  return Array.isArray(material) ? Math.max(1, geometry.groups.length) : 1;
}

/** Records (or replaces) a kind of the entered CB. */
export function renderBiota_set(kind: Omit<RenderBiotaKind, 'drawn'> & { drawn?: number }): void {
  kinds.set(kind.key, { ...kind, drawn: kind.drawn ?? kind.total });
}

/** How many of a kind are drawn now (and on the CB, when it changes). */
export function renderBiota_drawn(key: string, drawn: number, total?: number): void {
  const kind = kinds.get(key);
  if (!kind) return;
  kind.drawn = drawn;
  if (total !== undefined) kind.total = total;
}

/** Forgets one family's kinds (a new CB, or that family rebuilt); the peak restarts with the field. */
export function renderBiota_clear(family: RenderBiotaFamily): void {
  for (const [key, kind] of kinds) if (kind.family === family) kinds.delete(key);
  if (family === 'field') peak = 0;
}

/** Biota triangles drawn now; keeps the peak. Called once a frame. */
export function renderBiota_frame(): number {
  let sum = 0;
  for (const kind of kinds.values()) sum += kind.triangles * kind.drawn;
  peak = Math.max(peak, sum);
  return sum;
}

/** How many instances of a kind with this many triangles fit in the budget beside `others` triangles. */
export function renderBiota_capacity(triangles: number, budget: number, others = 0): number {
  return triangles <= 0 ? Infinity : Math.max(0, Math.floor((budget - others) / triangles));
}

export interface RenderBiotaReport {
  budget: number;
  /** Triangles if every instance were drawn, drawn now, and the most drawn in a frame on this CB. */
  all: number;
  drawn: number;
  peak: number;
  draws: number;
  kinds: (RenderBiotaKind & { all: number; share: number; capacity: number })[];
}

/** The table: per kind its cost, its share of the budget (the game's, gameBiotaCost_BUDGET) at full count, and how many of it alone would fit. */
export function renderBiota_report(budget: number): RenderBiotaReport {
  const list = [...kinds.values()].map((k) => ({
    ...k,
    all: k.triangles * k.total,
    share: +((k.triangles * k.total) / budget).toFixed(3),
    capacity: renderBiota_capacity(k.triangles, budget),
  }));
  list.sort((a, b) => b.all - a.all);
  return {
    budget,
    all: list.reduce((s, k) => s + k.all, 0),
    drawn: renderBiota_frame(),
    peak,
    draws: list.reduce((s, k) => s + (k.drawn > 0 ? k.draws : 0), 0),
    kinds: list,
  };
}

/**
 * Whether a point at radius `far` in direction `toward` (unit) can be above the horizon of an eye at `eye`, over a
 * ball of radius `ground` (the lowest surface); `slack` = the point's spread (a chunk's angular radius). Shared by the
 * field and batch culling.
 */
export function renderBiota_overHorizon(eye: THREE.Vector3, eyeDistance: number, toward: THREE.Vector3, far: number, ground: number, slack = 0): boolean {
  if (eyeDistance <= ground) return true; // under the surface (caves): no horizon to hide behind
  const angle = Math.acos(Math.max(-1, Math.min(1, eye.dot(toward) / eyeDistance)));
  const reach = Math.acos(ground / eyeDistance) + Math.acos(Math.min(1, ground / Math.max(ground, far)));
  return angle - slack <= reach;
}
