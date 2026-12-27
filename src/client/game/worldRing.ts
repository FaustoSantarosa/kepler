// @file Which planets and moons have a ring, and its shape (notes WORLD.md §13): flat crowns, one inside the other, with
// free gaps where moons pass. Drawn from the seed and the body as it was generated, so a ring never changes, whatever
// happens to its body's air. Only looked at: nothing collides with it. Integers only (lengths in tenths of a world unit).
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldSystem, WorldSystemBody } from './worldSystem';
import config from './worldRing.config.json';

/**
 * Lengths in tenths of a world unit, chances and shares in percent. `chance`: a body with air has a ring. `clear`: free
 * space between a crown and an air next to it, drawn for each (its least: clouds may stand 1.5 units over the air). `skipUnder`: a crown narrower than this is left out
 * (moons whose airs nearly touch). `thickness`: all crowns of a body.
 * No moons: `inner` and `outer`: radii, percent of its air's radius; `polygonChance`: not round, with `polygonSides`;
 * `lockedTwilightChance`: a tide-locked body's ring lies in its twilight zone, else in its orbit's plane.
 * With moons: `last`: how wide the crown outside the last moon is.
 */
export type WorldRingConfig = typeof config;
export const worldRing_CONFIG: WorldRingConfig = config;

export interface WorldRing {
  /** What it lies in: its body's equator, the plane its body's moons (or the body itself) go round in, or its twilight zone. */
  plane: 'equator' | 'orbit' | 'twilight';
  /** 0 = round, else its sides (radii are then to the middle of a side). */
  sides: number;
  /** Each crown's inner and outer radius, from the body out. */
  crowns: [number, number][];
  thickness: number;
  /** Its body's first air (its color is an offset from that air's), and that air's seed. */
  air: string;
  seed: number;
}

/** 1 / cos(180° / sides) × 1000: how much farther a polygon's corners reach than its sides. */
const CORNER: Record<number, number> = { 6: 1155, 7: 1110, 8: 1083, 9: 1065 };

const made = new WeakMap<WorldSystem, (WorldRing | null)[]>();

/** A body's ring, or null. */
export function worldRing_of(system: WorldSystem, index: number): WorldRing | null {
  let rings = made.get(system);
  if (!rings) {
    rings = [];
    made.set(system, rings);
    // Planets come before their moons, so each finds its planet's (and an earlier moon's) ring decided.
    for (const body of system.bodies) rings.push(worldRing_roll(system, body, rings));
  }
  return rings[index] ?? null;
}

/** How far a ring reaches from its body's center, corners included. */
export function worldRing_reach(ring: WorldRing): number {
  return worldRing_corner(ring.crowns[ring.crowns.length - 1][1], ring.sides);
}

/** A body's radius with its air as it was generated. */
export function worldRing_airTop(system: WorldSystem, index: number): number {
  return system.bodies[index].size * 5 + (system.values[index]?.airHeight ?? 0);
}

function worldRing_corner(radius: number, sides: number): number {
  return sides ? Math.ceil((radius * (CORNER[sides] ?? 1155)) / 1000) : radius;
}

function worldRing_roll(system: WorldSystem, body: WorldSystemBody, before: readonly (WorldRing | null)[]): WorldRing | null {
  const air = system.values[body.index]?.air;
  if (body.kind === 'star' || !air) return null;
  // Each choice has its own number, so a new one moves no other.
  const worldRing_range = (choice: number, [min, max]: number[]) => gameRandom_range(min, max, system.seed, choice, body.index, gameRandom_PURPOSE.ring);
  const worldRing_chance = (choice: number, percent: number) => gameRandom_below(100, system.seed, choice, body.index, gameRandom_PURPOSE.ring) < percent;
  if (!worldRing_chance(0, config.chance)) return null;
  if (body.kind === 'moon' && before[body.parent]) return null; // its planet's ring leaves no room for its own
  const base = { thickness: worldRing_range(1, config.thickness), air: air === 'carbon' ? 'co2' : air, seed: system.seed + body.index * 37 };
  const top = worldRing_airTop(system, body.index);
  const moons = system.bodies.filter((b) => b.kind === 'moon' && b.parent === body.index).sort((a, b) => a.orbitRadius - b.orbitRadius);
  if (moons.length > 0) {
    const crowns: [number, number][] = [];
    const worldRing_clear = (k: number) => worldRing_range(20 + k, config.clear);
    let from = top;
    moons.forEach((moon, k) => {
      const moonTop = worldRing_airTop(system, moon.index);
      const outer = moon.orbitRadius * 10 - moonTop - worldRing_clear(k * 2 + 1);
      let inner = from + worldRing_clear(k * 2);
      // The first crown starts anywhere from the planet's air on; the others fill the space between two moons.
      if (k === 0) inner = worldRing_range(2, [inner, Math.max(inner, outer - config.skipUnder)]);
      if (outer - inner >= config.skipUnder) crowns.push([inner, outer]);
      from = Math.max(from, moon.orbitRadius * 10 + moonTop);
    });
    const start = from + worldRing_clear(moons.length * 2);
    crowns.push([start, start + worldRing_range(3, config.last)]);
    return { ...base, plane: 'orbit', sides: 0, crowns };
  }
  const plane = !body.tideLocked ? 'equator' : worldRing_chance(4, config.lockedTwilightChance) ? 'twilight' : 'orbit';
  const sides = worldRing_chance(5, config.polygonChance) ? worldRing_range(6, config.polygonSides) : 0;
  const inner = Math.max(top + config.clear[0], Math.floor((top * worldRing_range(7, config.inner)) / 100));
  const wanted = Math.floor((top * worldRing_range(8, config.outer)) / 100);
  const room = Math.floor((worldRing_room(system, body, plane, before) * 1000) / worldRing_corner(1000, sides));
  const outer = Math.min(wanted, room);
  return outer - inner < config.skipUnder ? null : { ...base, plane, sides, crowns: [[inner, outer]] };
}

/** How far a moon's ring may reach: into its planet's air (user) but not its ground, and never to the planet's other moon. */
function worldRing_room(system: WorldSystem, body: WorldSystemBody, plane: WorldRing['plane'], before: readonly (WorldRing | null)[]): number {
  if (body.kind !== 'moon') return Number.MAX_SAFE_INTEGER / 1e6;
  // A ring in the twilight zone stands across the way to the planet, so it never comes nearer to it.
  let room = plane === 'twilight' ? body.orbitRadius * 10 : body.orbitRadius * 10 - system.bodies[body.parent].size * 5 - config.clear[0];
  for (const other of system.bodies) {
    if (other.kind !== 'moon' || other.parent !== body.parent || other === body) continue;
    const ring = before[other.index];
    const reach = Math.max(worldRing_airTop(system, other.index), ring ? worldRing_reach(ring) : 0);
    room = Math.min(room, Math.abs(other.orbitRadius - body.orbitRadius) * 10 - reach - config.clear[0]);
  }
  return room;
}
