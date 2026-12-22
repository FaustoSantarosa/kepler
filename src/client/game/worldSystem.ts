// @file The run's solar system as data: suns, planets and moons on rails (position = function of time), spin, tags,
// and the small rolls every system makes (axial tilt, tidal lock, star size, spin period). Integers only. Generation
// order: worldSystemRoll (ranges in worldSystem.config.json, edited in the orbits lab); a body's physical values
// (core, gravity, air, sea, temperature) are rolled there too through worldBodyRoll, read through worldBodyGame.
//
// Bodies never need to be sent: every browser computes them from the seed and the tick (worldSystem_position).
import config from './worldSystem.config.json';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameTrig_ONE, gameTrig_angleAt, gameTrig_angleAtFine, gameTrig_cosFine, gameTrig_sinFine } from './gameTrig';
import type { WorldBodyValues } from './worldBody';
import { worldSystemSuns_baseSize } from './worldSystemSuns';

export interface WorldSystemBody {
  index: number;
  kind: 'star' | 'planet' | 'moon';
  /** Index of the body it orbits (-1 for a star). Planets orbit body 0, which stands for the system's center. */
  parent: number;
  /** Icosphere subdivision of its surface (radius = subdivision / 2 world units). Star: its drawn radius in units. */
  size: number;
  /** Planets: their orbit slot (0 innermost; orbit = push + firstOrbit + slot × orbitStep + jitter). -1 otherwise. */
  slot: number;
  /** Distance to the parent (world units) and time for one orbit (ticks), start angle (1/4096 turns). */
  orbitRadius: number;
  orbitTicks: number;
  orbitPhase: number;
  /** Suns only: center of their orbit (world units, system frame; 0 except for three suns). */
  centerX: number;
  centerZ: number;
  /** Orbit plane: y += z × orbitTilt / 12 (a moon shares its planet's). */
  orbitTilt: number;
  /** Axial tilt (1/4096 turns): the spin axis leans this far from the system's +Y, about the system's X axis. */
  axisTilt: number;
  /**
   * Tide-locked: it turns once per orbit, its frame's +X (the sagittal axis) always facing what it orbits (the
   * system's center for a planet). Upright (no axial tilt), its day as long as its orbit.
   */
  tideLocked: boolean;
  /** Planets: index of its one tide-locked moon (at most one per planet), -1 when none. Always -1 for others. */
  lockedMoon: number;
  /** Spin angle at tick 0 (1/4096 turns). */
  spinPhase: number;
  dayTicks: number;
  /** Suns only: surface heat (3000 red dwarf … 9000 white-blue; worldBody reads the main sun's). Planets and moons: worldBody. */
  temperature: number;
  radiation: number;
  /** Interference level from the core / storms 0..3 (voice jitter). */
  interference: number;
  /** Base hue 0..359 for ground colors, and the color drawn in the sky (0xRRGGBB). */
  hue: number;
  color: number;
}

export interface WorldSystem {
  /** The run's seed (each body's physical values follow from it: worldBodyRoll). */
  seed: number;
  bodies: WorldSystemBody[];
  /** The planet the crew arrives at. */
  landing: number;
  /** How much further than a lone sun the suns reach (world units): planets are pushed out by it. */
  push: number;
  /** The suns' heat factor (percent, 100 = an average system): summed sizes × summed color heats (worldBodyFit_sunHeat). */
  heat: number;
  /** The body rolled first, with a habitable zone, and the second, with an atmosphere (-1 none). */
  first: number;
  second: number;
  /** Each planet's and moon's physical values (null for suns), by body index. */
  values: (WorldBodyValues | null)[];
}

/** Generation ranges ([min, max] both included) and steps, by stage: suns, planets, moons. */
export interface WorldSystemConfig {
  /** colorGap: a companion's kind is at least this many steps from every earlier sun's (1: just not the same kind). */
  suns: { colorGap?: number; countWeights: number[]; sizePercent: number[]; companionSizePercent: number[]; gapPercent: number[]; trioLoopPercent: number[]; orbitMinutes: number[] };
  planets: WorldSystemConfigBodies & { count: number[]; orbitMinutesPerOrder: number };
  /** tideZ: sea tide on a planet from its tide-locked moon, [smallest, biggest] height in z units (see worldTide). */
  /**
   * minMoons: the system's fewest moons; countWeights: weights of 0, 1, 2 moons per planet. minimumEclipse: percent of the
   * biggest sun's width the planet must cover seen from its eclipse moon, when the moon does not cover the sun seen from
   * the planet (notes WORLD.md §12).
   */
  moons: WorldSystemConfigBodies & { tideZ?: number[]; minMoons?: number; countWeights?: number[]; minimumEclipse?: number };
  /** Every tide in every system, scaled (100 = as tideZ gives it). One knob for all tides. */
  tides?: { scalePercent: number };
}

export interface WorldSystemConfigBodies {
  firstOrbit: number;
  orbitStep: number;
  orbitJitter: number[];
  size: number[];
  orbitMinutes: number[];
  dayMinutes: number[];
  axisTiltDegrees: number[];
  /** Chance (0–100) that a body turns once per orbit, always facing what it orbits. */
  tideLockPercent: number;
}

export const worldSystem_CONFIG = config as unknown as WorldSystemConfig;

/**
 * Position of a body at a tick, in z units (1/64 world unit; star at the origin). Integers. The orbit angle is fine
 * (gameTrig_angleAtFine), so bodies move a little every tick instead of jumping a table step every few seconds.
 */
export function worldSystem_position(system: WorldSystem, index: number, tick: number): [number, number, number] {
  const body = system.bodies[index];
  const Z = worldSystem_Z_PER_UNIT;
  // Suns circle their own center; planets circle the system's center (body 0 stands for it, wherever the suns are).
  const parent = body.parent < 0 ? null : system.bodies[body.parent];
  const base: [number, number, number] = !parent ? [body.centerX * Z, 0, body.centerZ * Z] : parent.kind === 'star' ? [0, 0, 0] : worldSystem_position(system, body.parent, tick);
  if (body.orbitRadius === 0) return base;
  const angle = gameTrig_angleAtFine(tick, body.orbitTicks, body.orbitPhase);
  const radius = body.orbitRadius * Z;
  const x = Math.floor((gameTrig_cosFine(angle) * radius) / gameTrig_ONE);
  const z = Math.floor((gameTrig_sinFine(angle) * radius) / gameTrig_ONE);
  return [base[0] + x, base[1] + Math.floor((z * body.orbitTilt) / 12), base[2] + z];
}

/** z units per world unit (positions are in z units). */
export const worldSystem_Z_PER_UNIT = 64;

/** A planet's small out-of-plane offset (y += z × tilt / 12), so orbits don't all overlap in the sky. */
export function worldSystem_orbitTilt(index: number): number {
  return (index % 3) - 1;
}

/** Axial tilt from its own stream (tick 3, by body index), so adding it moved no other draw. Suns stand straight. */
export function worldSystem_axisTilt(seed: number, body: WorldSystemBody, settings: WorldSystemConfig): number {
  if (body.kind === 'star') return 0;
  const [min, max] = (body.kind === 'moon' ? settings.moons : settings.planets).axisTiltDegrees;
  return Math.trunc((gameRandom_range(min, max, seed, 3, body.index, gameRandom_PURPOSE.system) * 4096) / 360);
}

/**
 * Tide lock from its own stream (tick 4, by body index). Its +X then points along -(its offset from the parent). At
 * most one locked moon per planet: the innermost that rolls it (moons come in order, inner first), noted on the planet.
 */
export function worldSystem_tideLock(seed: number, body: WorldSystemBody, bodies: WorldSystemBody[], settings: WorldSystemConfig): void {
  if (body.kind === 'star' || body.orbitTicks <= 0) return;
  const planet = body.kind === 'moon' ? bodies[body.parent] : null;
  if (planet && planet.lockedMoon >= 0) return;
  const chance = (body.kind === 'moon' ? settings.moons : settings.planets).tideLockPercent ?? 0;
  if (gameRandom_below(100, seed, 4, body.index, gameRandom_PURPOSE.system) >= chance) return;
  body.tideLocked = true;
  body.axisTilt = 0;
  if (planet?.tideLocked) {
    // Held between its locked planet and the sun (WORLD.md §7.6): once per the planet's year, on the planet–center
    // line (the shared orbit tilt keeps it there); both hot faces look at the sun, its shadow stays on the planet's.
    body.orbitTicks = planet.orbitTicks;
    body.orbitPhase = (planet.orbitPhase + 2048) & 4095;
  }
  body.dayTicks = body.orbitTicks;
  body.spinPhase = body.orbitPhase + 2048;
  if (planet) planet.lockedMoon = body.index;
}

/** A body's tag where it must be told apart (space labels, HUD): no names, its kind's sign and its index (as ?body= and the labs). */
export function worldSystem_tag(body: Pick<WorldSystemBody, 'kind' | 'index'>): string {
  return `${body.kind === 'star' ? '☀' : body.kind === 'moon' ? '○' : '●'} ${body.index}`;
}

/** The planet's spin angle (1/4096 turns) at a tick: day and night. */
export function worldSystem_spin(system: WorldSystem, index: number, tick: number): number {
  const body = system.bodies[index];
  return gameTrig_angleAt(tick, body.dayTicks, body.spinPhase);
}

export interface WorldSystemRng {
  pick: (n: number) => number;
  range: (min: number, max: number) => number;
}

/** Draws in a fixed order from the seed: the order of calls decides the whole system. `stream`: an independent one. */
export function worldSystem_rng(seed: number, stream: number): WorldSystemRng {
  let serial = 0;
  const rng: WorldSystemRng = {
    pick: (n) => gameRandom_below(n, seed, stream, ++serial, gameRandom_PURPOSE.system),
    range: (min, max) => gameRandom_range(min, max, seed, stream, ++serial, gameRandom_PURPOSE.system),
  };
  return rng;
}

/**
 * Spin period (ticks, against the stars) giving a sunrise-to-sunrise day of `sunDayTicks` for a planet circling the
 * center once every `yearTicks` (0: not a planet, the day is the spin). Spin and orbit turn the same way, so the sun
 * crosses the sky at 1/spin − 1/year turns per tick: the visible day stays independent of the year.
 */
export function worldSystem_spinTicks(sunDayTicks: number, yearTicks: number): number {
  if (yearTicks <= 0) return sunDayTicks;
  return Math.max(1, Math.floor((sunDayTicks * yearTicks) / (sunDayTicks + yearTicks)));
}

/** Core interference by weight (one pick of 16): the worst planet is the rarest (assumption #79). */
export const worldSystem_INTERFERENCE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3];

/** The main star's drawn radius: its kind's base size scaled by sizePercent (assumption #26). Own stream, so other draws stay put. */
export function worldSystem_starSize(seed: number, starHue: number, settings: WorldSystemConfig): number {
  const [min, max] = settings.suns.sizePercent;
  return Math.max(24, Math.floor((worldSystemSuns_baseSize(starHue) * gameRandom_range(min, max, seed, 1, 0, gameRandom_PURPOSE.system)) / 100));
}

/** A body with every value at its default (the roll fills them in). */
export function worldSystem_blank(): WorldSystemBody {
  return {
    index: 0, kind: 'planet', parent: 0, size: 20, slot: -1, orbitRadius: 0, orbitTicks: 0, orbitPhase: 0, centerX: 0, centerZ: 0, orbitTilt: 0, axisTilt: 0, tideLocked: false, lockedMoon: -1, spinPhase: 0, dayTicks: 20 * 60 * 4,
    temperature: 0, radiation: 0,
    interference: 0, hue: 120, color: 0xffffff,
  };
}
