// @file The run's solar system from the seed: one to three suns, planets and moons on rails (position = function of
// time), each body's axial tilt and tidal lock, size, day length, radiation, interference and colors. Integers only.
// Generation ranges live in worldSystem.config.json (edited in the orbits lab). A body's physical values (core,
// gravity, air, sea, temperature) come from worldBody, read by the game through worldBodyGame.
//
// Bodies never need to be sent: every browser computes them from the seed and the tick (worldSystem_position).
import config from './worldSystem.config.json';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameTrig_ONE, gameTrig_angleAt, gameTrig_angleAtFine, gameTrig_cosFine, gameTrig_sinFine } from './gameTrig';
import { worldSystemSuns_COLORS, worldSystemSuns_baseSize, worldSystemSuns_companion, worldSystemSuns_count, worldSystemSuns_place } from './worldSystemSuns';

export interface WorldSystemBody {
  index: number;
  kind: 'star' | 'planet' | 'moon';
  /** Index of the body it orbits (-1 for a star). Planets orbit body 0, which stands for the system's center. */
  parent: number;
  /** Icosphere subdivision of its surface (radius = subdivision / 2 world units). Star: its drawn radius in units. */
  size: number;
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
  /** The run's seed (each body's physical values follow from it: worldBody). */
  seed: number;
  bodies: WorldSystemBody[];
  /** The planet the crew arrives at. */
  landing: number;
}

/** Generation ranges ([min, max] both included) and steps, by stage: suns, planets, moons. */
export interface WorldSystemConfig {
  suns: { countWeights: number[]; sizePercent: number[]; companionSizePercent: number[]; gapPercent: number[]; trioLoopPercent: number[]; orbitMinutes: number[] };
  planets: WorldSystemConfigBodies & { count: number[]; orbitMinutesPerOrder: number };
  /** tideZ: sea tide on a planet from its tide-locked moon, [smallest, biggest] height in z units (see worldTide). */
  moons: WorldSystemConfigBodies & { tideZ?: number[] };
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

/** Bodies have no names (only kind and index); the draws the old names made are still taken (worldSystem_rng skipName). */
const OLD_NAME_SYLLABLES = 20;

export function worldSystem_generate(seed: number, settings: WorldSystemConfig = worldSystem_CONFIG): WorldSystem {
  const rng = worldSystem_rng(seed, 0);
  const pick = rng.pick;
  const range = rng.range;
  const skipName = rng.skipName;

  const starHue = pick(4); // 0 red dwarf, 1 orange, 2 yellow, 3 white-blue
  skipName();
  const star: WorldSystemBody = {
    ...worldSystem_blank(), index: 0, kind: 'star', parent: -1, size: worldSystem_starSize(seed, starHue, settings),
    color: worldSystemSuns_COLORS[starHue], temperature: 3000 + starHue * 2000,
  };
  // Companion suns: their own stream, so the rest of the system draws exactly as with one sun.
  const sunRng = worldSystem_rng(seed, 2);
  const companions: WorldSystemBody[] = [];
  for (let s = worldSystemSuns_count(sunRng, settings); s > 1; s--) {
    companions.push(worldSystemSuns_companion(sunRng, settings, worldSystem_blank()));
    sunRng.skipName();
  }
  const reach = worldSystemSuns_place(sunRng, settings, [star, ...companions]);
  /** Planets move out by however much further than a lone sun the suns reach. */
  const push = Math.max(0, reach - star.size);

  const bodies: WorldSystemBody[] = [star];
  const P = settings.planets;
  const M = settings.moons;
  const planetCount = range(P.count[0], P.count[1]);
  for (let p = 0; p < planetCount; p++) {
    const orbitRadius = push + P.firstOrbit + p * P.orbitStep + range(P.orbitJitter[0], P.orbitJitter[1]);
    skipName();
    const planet = worldSystem_planet(rng, bodies.length, 0, orbitRadius, starHue, p, P, P.orbitMinutesPerOrder * p);
    planet.orbitTilt = worldSystem_orbitTilt(planet.index);
    bodies.push(planet);
    const moons = pick(3) === 0 ? 1 : pick(4) === 0 ? 2 : 0;
    for (let m = 0; m < moons; m++) {
      skipName();
      const moon = worldSystem_planet(rng, bodies.length, planet.index, M.firstOrbit + m * M.orbitStep + range(M.orbitJitter[0], M.orbitJitter[1]), starHue, p, M, 0);
      moon.kind = 'moon';
      moon.size = worldSystem_evenSize(range, M.size);
      moon.orbitTilt = planet.orbitTilt;
      bodies.push(moon);
    }
  }
  const candidates = bodies.filter((b) => b.kind === 'planet');
  const landing = candidates[pick(candidates.length)].index;
  // Companion suns go last, so every planet and moon keeps its index whatever the number of suns.
  for (const sun of companions) bodies.push({ ...sun, index: bodies.length });
  for (const body of bodies) {
    body.axisTilt = worldSystem_axisTilt(seed, body, settings);
    body.spinPhase = body.orbitPhase;
    worldSystem_tideLock(seed, body, bodies, settings);
  }
  return { seed, bodies, landing };
}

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
function worldSystem_orbitTilt(index: number): number {
  return (index % 3) - 1;
}

/** Axial tilt from its own stream (tick 3, by body index), so adding it moved no other draw. Suns stand straight. */
function worldSystem_axisTilt(seed: number, body: WorldSystemBody, settings: WorldSystemConfig): number {
  if (body.kind === 'star') return 0;
  const [min, max] = (body.kind === 'moon' ? settings.moons : settings.planets).axisTiltDegrees;
  return Math.trunc((gameRandom_range(min, max, seed, 3, body.index, gameRandom_PURPOSE.system) * 4096) / 360);
}

/**
 * Tide lock from its own stream (tick 4, by body index). Its +X then points along -(its offset from the parent). At
 * most one locked moon per planet: the innermost that rolls it (moons come in order, inner first), noted on the planet.
 */
function worldSystem_tideLock(seed: number, body: WorldSystemBody, bodies: WorldSystemBody[], settings: WorldSystemConfig): void {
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
  /** Takes the draws an old name took (so every orbit and day keeps its draw), makes nothing. */
  skipName: () => void;
}

/** Draws in a fixed order from the seed: the order of calls decides the whole system. `stream`: an independent one. */
function worldSystem_rng(seed: number, stream: number): WorldSystemRng {
  let serial = 0;
  const rng: WorldSystemRng = {
    pick: (n) => gameRandom_below(n, seed, stream, ++serial, gameRandom_PURPOSE.system),
    range: (min, max) => gameRandom_range(min, max, seed, stream, ++serial, gameRandom_PURPOSE.system),
    skipName: () => {
      const parts = 2 + rng.pick(2);
      for (let i = 0; i < parts; i++) rng.pick(OLD_NAME_SYLLABLES);
    },
  };
  return rng;
}

function worldSystem_planet(
  rng: WorldSystemRng,
  index: number,
  parent: number,
  orbitRadius: number,
  starHue: number,
  order: number,
  ranges: WorldSystemConfigBodies,
  extraMinutes: number,
): WorldSystemBody {
  const { pick, range } = rng;
  const size = worldSystem_evenSize(range, ranges.size);
  // The old air, oxygen, temperature, gravity, breathable and sea picks are gone (worldBody gives a body's physics
  // now) but still drawn, in the same order, so every orbit and day keeps its draw (decision 0021).
  const air = pick(5); // 0 none, 1 oxygen, 2 methane, 3 co2, 4 nitrogen
  const oxygen = air === 1 ? range(1, 3) : air === 0 ? 0 : pick(2);
  const temperature = 35 + starHue * 15 - order * 35 + range(-20, 20);
  pick(5); // gravity
  const orbitTicks = 20 * 60 * (range(ranges.orbitMinutes[0], ranges.orbitMinutes[1]) + extraMinutes);
  const orbitPhase = pick(4096);
  const dayTicks = worldSystem_spinTicks(20 * 60 * range(ranges.dayMinutes[0], ranges.dayMinutes[1]), parent === 0 ? orbitTicks : 0);
  if (air === 1 && oxygen >= 2 && temperature > -20 && temperature < 45) pick(2); // breathable
  const radiation = air === 0 ? range(2, 7) : range(0, 4);
  if (air !== 0) pick(5); // sea
  return {
    ...worldSystem_blank(),
    index, kind: 'planet', parent, size, orbitRadius, orbitTicks, orbitPhase, dayTicks, radiation,
    interference: worldSystem_INTERFERENCE[pick(worldSystem_INTERFERENCE.length)],
    hue: pick(360),
    color: [0xc2a37a, 0x7aa0c2, 0xa7c27a, 0xc27a7a, 0x9a8ac8, 0xd0d0d0][pick(6)],
  };
}

/**
 * Spin period (ticks, against the stars) giving a sunrise-to-sunrise day of `sunDayTicks` for a planet circling the
 * center once every `yearTicks` (0: not a planet, the day is the spin). Spin and orbit turn the same way, so the sun
 * crosses the sky at 1/spin − 1/year turns per tick: the visible day stays independent of the year.
 */
function worldSystem_spinTicks(sunDayTicks: number, yearTicks: number): number {
  if (yearTicks <= 0) return sunDayTicks;
  return Math.max(1, Math.floor((sunDayTicks * yearTicks) / (sunDayTicks + yearTicks)));
}

/** Core interference by weight (one pick of 16): the worst planet is the rarest (assumption #79). */
const worldSystem_INTERFERENCE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3];

/**
 * A body's size (its grid's subdivision), even only: the cave layer's grid is half of it (notes WORLD.md §7, decision
 * 0023). One draw, as before, so later draws keep their place.
 */
function worldSystem_evenSize(range: (min: number, max: number) => number, size: number[]): number {
  return 2 * range(Math.ceil(size[0] / 2), Math.floor(size[1] / 2));
}

/** The main star's drawn radius: its kind's base size scaled by sizePercent (assumption #26). Own stream, so other draws stay put. */
function worldSystem_starSize(seed: number, starHue: number, settings: WorldSystemConfig): number {
  const [min, max] = settings.suns.sizePercent;
  return Math.max(24, Math.floor((worldSystemSuns_baseSize(starHue) * gameRandom_range(min, max, seed, 1, 0, gameRandom_PURPOSE.system)) / 100));
}

function worldSystem_blank(): WorldSystemBody {
  return {
    index: 0, kind: 'planet', parent: 0, size: 20, orbitRadius: 0, orbitTicks: 0, orbitPhase: 0, centerX: 0, centerZ: 0, orbitTilt: 0, axisTilt: 0, tideLocked: false, lockedMoon: -1, spinPhase: 0, dayTicks: 20 * 60 * 4,
    temperature: 0, radiation: 0,
    interference: 0, hue: 120, color: 0xffffff,
  };
}
