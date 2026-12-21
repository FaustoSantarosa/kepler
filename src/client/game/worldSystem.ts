// @file The run's solar system from the seed: one to three suns, planets and moons on rails (position = function of
// time), each body's axial tilt, and each planet's conditions (size, gravity, day length, air, temperature, radiation,
// sea, layers). Integers only. Generation ranges live in worldSystem.config.json (edited in the orbits lab).
//
// Bodies never need to be sent: every browser computes them from the seed and the tick (worldSystem_position).
import config from './worldSystem.config.json';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameTrig_ONE, gameTrig_angleAt, gameTrig_angleAtFine, gameTrig_cosFine, gameTrig_sinFine } from './gameTrig';
import { worldSystemSuns_COLORS, worldSystemSuns_baseSize, worldSystemSuns_companion, worldSystemSuns_count, worldSystemSuns_place } from './worldSystemSuns';

export type WorldSystemAir = 'none' | 'oxygen' | 'methane' | 'co2' | 'nitrogen';

export interface WorldSystemBody {
  index: number;
  kind: 'star' | 'planet' | 'moon';
  /** Index of the body it orbits (-1 for a star). Planets orbit body 0, which stands for the system's center. */
  parent: number;
  name: string;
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
  /** Gravity: subtract `gravity` z units/tick from the vertical speed every `gravityEvery` ticks. */
  gravity: number;
  gravityEvery: number;
  air: WorldSystemAir;
  /** Oxygen in the environment 0..3 (a tank recharges from it). */
  oxygen: number;
  breathable: boolean;
  temperature: number;
  radiation: number;
  /** Percent of the surface under water (0 = no sea). */
  seaPercent: number;
  /** Shells: 1 surface only, 2 + core, 3 + clouds. */
  layers: number;
  /** Interference level from the core / storms 0..3 (voice jitter). */
  interference: number;
  /** Base hue 0..359 for ground colors, and the color drawn in the sky (0xRRGGBB). */
  hue: number;
  color: number;
}

export interface WorldSystem {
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

const SYLLABLES = ['ka', 'ri', 'to', 'ne', 'lu', 'ma', 'zo', 'xi', 've', 'ra', 'an', 'ul', 'te', 'os', 'mi', 'dar', 'kep', 'ler', 'sa', 'go'];

export function worldSystem_generate(seed: number, settings: WorldSystemConfig = worldSystem_CONFIG): WorldSystem {
  const rng = worldSystem_rng(seed, 0);
  const pick = rng.pick;
  const range = rng.range;
  const name = rng.name;

  const starHue = pick(4); // 0 red dwarf, 1 orange, 2 yellow, 3 white-blue
  const star: WorldSystemBody = {
    ...worldSystem_blank(), index: 0, kind: 'star', parent: -1, name: name(), size: worldSystem_starSize(seed, starHue, settings),
    color: worldSystemSuns_COLORS[starHue], temperature: 3000 + starHue * 2000,
  };
  // Companion suns: their own stream, so the rest of the system draws exactly as with one sun.
  const sunRng = worldSystem_rng(seed, 2);
  const companions: WorldSystemBody[] = [];
  for (let s = worldSystemSuns_count(sunRng, settings); s > 1; s--) companions.push({ ...worldSystemSuns_companion(sunRng, settings, worldSystem_blank()), name: sunRng.name() });
  const reach = worldSystemSuns_place(sunRng, settings, [star, ...companions]);
  /** Planets move out by however much further than a lone sun the suns reach. */
  const push = Math.max(0, reach - star.size);

  const bodies: WorldSystemBody[] = [star];
  const P = settings.planets;
  const M = settings.moons;
  const planetCount = range(P.count[0], P.count[1]);
  for (let p = 0; p < planetCount; p++) {
    const orbitRadius = push + P.firstOrbit + p * P.orbitStep + range(P.orbitJitter[0], P.orbitJitter[1]);
    const planet = worldSystem_planet(rng, name(), bodies.length, 0, orbitRadius, starHue, p, P, P.orbitMinutesPerOrder * p);
    planet.orbitTilt = worldSystem_orbitTilt(planet.index);
    bodies.push(planet);
    const moons = pick(3) === 0 ? 1 : pick(4) === 0 ? 2 : 0;
    for (let m = 0; m < moons; m++) {
      const moon = worldSystem_planet(rng, name(), bodies.length, planet.index, M.firstOrbit + m * M.orbitStep + range(M.orbitJitter[0], M.orbitJitter[1]), starHue, p, M, 0);
      moon.kind = 'moon';
      moon.size = range(M.size[0], M.size[1]);
      moon.layers = 1;
      moon.seaPercent = 0;
      moon.air = 'none';
      moon.oxygen = 0;
      moon.breathable = false;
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
  return { bodies, landing };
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
  body.dayTicks = body.orbitTicks;
  body.spinPhase = body.orbitPhase + 2048;
  if (planet) planet.lockedMoon = body.index;
}

/** The planet's spin angle (1/4096 turns) at a tick: day and night. */
export function worldSystem_spin(system: WorldSystem, index: number, tick: number): number {
  const body = system.bodies[index];
  return gameTrig_angleAt(tick, body.dayTicks, body.spinPhase);
}

export interface WorldSystemRng {
  pick: (n: number) => number;
  range: (min: number, max: number) => number;
  name: () => string;
}

/** Draws in a fixed order from the seed: the order of calls decides the whole system. `stream`: an independent one. */
function worldSystem_rng(seed: number, stream: number): WorldSystemRng {
  let serial = 0;
  const rng: WorldSystemRng = {
    pick: (n) => gameRandom_below(n, seed, stream, ++serial, gameRandom_PURPOSE.system),
    range: (min, max) => gameRandom_range(min, max, seed, stream, ++serial, gameRandom_PURPOSE.system),
    name: () => {
      const parts = 2 + rng.pick(2);
      let text = '';
      for (let i = 0; i < parts; i++) text += SYLLABLES[rng.pick(SYLLABLES.length)];
      return text[0].toUpperCase() + text.slice(1);
    },
  };
  return rng;
}

function worldSystem_planet(
  rng: WorldSystemRng,
  name: string,
  index: number,
  parent: number,
  orbitRadius: number,
  starHue: number,
  order: number,
  ranges: WorldSystemConfigBodies,
  extraMinutes: number,
): WorldSystemBody {
  const { pick, range } = rng;
  /** Set while the body is built (draws stay in their order): the day below needs it. */
  let orbitTicksOf = 0;
  const size = range(ranges.size[0], ranges.size[1]);
  const airs: WorldSystemAir[] = ['none', 'oxygen', 'methane', 'co2', 'nitrogen'];
  const air = airs[pick(airs.length)];
  const oxygen = air === 'oxygen' ? range(1, 3) : air === 'none' ? 0 : pick(2);
  const temperature = 35 + starHue * 15 - order * 35 + range(-20, 20);
  const gravityChoice = pick(5); // 0 very low … 4 high
  const gravity = [1, 1, 1, 2, 2][gravityChoice];
  const gravityEvery = [3, 2, 1, 2, 1][gravityChoice];
  return {
    ...worldSystem_blank(),
    index, kind: 'planet', parent, name, size, orbitRadius,
    orbitTicks: (orbitTicksOf = 20 * 60 * (range(ranges.orbitMinutes[0], ranges.orbitMinutes[1]) + extraMinutes)),
    orbitPhase: pick(4096),
    dayTicks: worldSystem_spinTicks(20 * 60 * range(ranges.dayMinutes[0], ranges.dayMinutes[1]), parent === 0 ? orbitTicksOf : 0),
    gravity, gravityEvery, air, oxygen,
    breathable: air === 'oxygen' && oxygen >= 2 && temperature > -20 && temperature < 45 && pick(2) === 0,
    temperature,
    radiation: air === 'none' ? range(2, 7) : range(0, 4),
    seaPercent: air === 'none' ? 0 : [0, 15, 30, 45, 60][pick(5)],
    layers: size >= 20 ? 3 : size >= 18 ? 2 : 1,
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

/** The main star's drawn radius: its kind's base size scaled by sizePercent (assumption #26). Own stream, so other draws stay put. */
function worldSystem_starSize(seed: number, starHue: number, settings: WorldSystemConfig): number {
  const [min, max] = settings.suns.sizePercent;
  return Math.max(24, Math.floor((worldSystemSuns_baseSize(starHue) * gameRandom_range(min, max, seed, 1, 0, gameRandom_PURPOSE.system)) / 100));
}

function worldSystem_blank(): WorldSystemBody {
  return {
    index: 0, kind: 'planet', parent: 0, name: '', size: 20, orbitRadius: 0, orbitTicks: 0, orbitPhase: 0, centerX: 0, centerZ: 0, orbitTilt: 0, axisTilt: 0, tideLocked: false, lockedMoon: -1, spinPhase: 0, dayTicks: 20 * 60 * 4,
    gravity: 1, gravityEvery: 1, air: 'none', oxygen: 0, breathable: false, temperature: 15, radiation: 0, seaPercent: 0, layers: 1,
    interference: 0, hue: 120, color: 0xffffff,
  };
}
