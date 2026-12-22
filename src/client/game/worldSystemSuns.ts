// @file The run's suns: one to three stars of their own size and color. A display feature: planets still orbit the
// system's center. Two suns face each other across their center of mass; three run on three interlocking loops.
//
// Every sun turns at the same angular speed, so they keep their distances and never touch. Draws come from their own
// random stream (tick 2), so a one-sun system is exactly what it was before suns could be more than one.
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import type { WorldSystemBody, WorldSystemConfig, WorldSystemRng } from './worldSystem';

/** Star kinds: 0 red dwarf, 1 orange, 2 yellow, 3 white-blue. */
export const worldSystemSuns_COLORS = [0xff7a50, 0xffb060, 0xfff0c0, 0xd8e8ff];

/** A kind's base drawn radius (world units). */
export function worldSystemSuns_baseSize(hue: number): number {
  return 40 + hue * 15;
}

/** How many suns (1–3), by the config's weights. */
export function worldSystemSuns_count(rng: WorldSystemRng, config: WorldSystemConfig): number {
  const weights = config.suns.countWeights;
  const total = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  let roll = rng.pick(Math.max(1, total));
  for (let i = 0; i < weights.length && i < 3; i++) {
    roll -= Math.max(0, weights[i]);
    if (roll < 0) return i + 1;
  }
  return 1;
}

/**
 * The kinds a new sun may take (notes WORLD.md §12): every earlier sun blocks the kinds less than `colorGap` steps from its
 * own. When nothing is left, the kinds farthest from the earlier suns.
 */
export function worldSystemSuns_hues(taken: readonly number[], config: WorldSystemConfig): number[] {
  const gap = config.suns.colorGap ?? 1;
  const worldSystemSuns_distance = (h: number) => Math.min(...taken.map((t) => Math.abs(h - t)), 99);
  const all = [0, 1, 2, 3];
  const open = all.filter((h) => worldSystemSuns_distance(h) >= gap);
  if (open.length > 0) return open;
  const best = Math.max(...all.map(worldSystemSuns_distance));
  return all.filter((h) => worldSystemSuns_distance(h) === best);
}

/** A sun kind's color index from its color. */
export function worldSystemSuns_hueOf(sun: WorldSystemBody): number {
  return Math.max(0, worldSystemSuns_COLORS.indexOf(sun.color));
}

/** A companion sun: its own kind (narrowed away from the earlier suns' kinds), color and (smaller) size. The caller sets its index. */
export function worldSystemSuns_companion(rng: WorldSystemRng, config: WorldSystemConfig, blank: WorldSystemBody, taken: readonly number[]): WorldSystemBody {
  const hues = worldSystemSuns_hues(taken, config);
  const hue = hues[rng.pick(hues.length)];
  const [min, max] = config.suns.companionSizePercent;
  const size = Math.max(12, Math.floor((worldSystemSuns_baseSize(hue) * rng.range(min, max)) / 100));
  return { ...blank, kind: 'star', parent: -1, size, color: worldSystemSuns_COLORS[hue], temperature: 3000 + hue * 2000 };
}

/**
 * Puts the suns on their orbits round the center (sets orbitRadius, orbitTicks, orbitPhase, centerX, centerZ) and
 * returns how far from the center the suns ever reach (outer edge, world units).
 */
export function worldSystemSuns_place(rng: WorldSystemRng, config: WorldSystemConfig, suns: WorldSystemBody[]): number {
  if (suns.length < 2) return suns[0]?.size ?? 0;
  const ticks = 20 * 60 * rng.range(config.suns.orbitMinutes[0], config.suns.orbitMinutes[1]);
  const phase = rng.pick(4096);
  const sizes = suns.map((s) => s.size).sort((a, b) => b - a);
  const gap = Math.floor(((sizes[0] + sizes[1]) * rng.range(config.suns.gapPercent[0], config.suns.gapPercent[1])) / 100);
  for (const sun of suns) sun.orbitTicks = ticks;
  if (suns.length === 2) {
    // Center of mass = the middle of the two outer edges: each sun's distance is the other's radius plus half the gap.
    const [a, b] = suns;
    a.orbitRadius = b.size + Math.ceil(gap / 2);
    b.orbitRadius = a.size + Math.ceil(gap / 2);
    a.orbitPhase = phase;
    b.orbitPhase = phase + 2048;
    return Math.max(a.orbitRadius + a.size, b.orbitRadius + b.size);
  }
  // Three loops of radius `loop` whose centers sit `offset` from the system's center, 120° apart; each sun starts at
  // its loop's own angle, so the three always form an equilateral triangle that breathes between √3·(loop − offset)
  // and √3·(loop + offset) apart. The closest pass keeps the two biggest suns `gap` apart.
  const loopPercent = Math.max(110, rng.range(config.suns.trioLoopPercent[0], config.suns.trioLoopPercent[1]));
  const closest = Math.ceil(((sizes[0] + sizes[1] + gap) * 1000) / 1732);
  const offset = Math.ceil((closest * 100) / (loopPercent - 100));
  const loop = Math.floor((offset * loopPercent) / 100);
  suns.forEach((sun, k) => {
    const angle = phase + Math.floor((k * 4096) / 3);
    sun.orbitRadius = loop;
    sun.orbitPhase = angle;
    sun.centerX = Math.trunc((gameTrig_cos(angle) * offset) / gameTrig_ONE);
    sun.centerZ = Math.trunc((gameTrig_sin(angle) * offset) / gameTrig_ONE);
  });
  return loop + offset + sizes[0];
}

