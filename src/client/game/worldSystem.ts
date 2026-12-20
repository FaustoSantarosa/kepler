// @file The run's solar system from the seed: a star, planets and moons on rails (position = function of time), and each
// planet's conditions (size, gravity, day length, air, temperature, radiation, sea, layers). Integers only.
//
// Bodies never need to be sent: every browser computes them from the seed and the tick (worldSystem_position).
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameTrig_ONE, gameTrig_angleAt, gameTrig_angleAtFine, gameTrig_cosFine, gameTrig_sinFine } from './gameTrig';

export type WorldSystemAir = 'none' | 'oxygen' | 'methane' | 'co2' | 'nitrogen';

export interface WorldSystemBody {
  index: number;
  kind: 'star' | 'planet' | 'moon';
  /** Index of the body it orbits (-1 for the star). */
  parent: number;
  name: string;
  /** Icosphere subdivision of its surface (radius = subdivision / 2 world units). Star: its drawn radius in units. */
  size: number;
  /** Distance to the parent (world units) and time for one orbit (ticks), start angle (1/4096 turns). */
  orbitRadius: number;
  orbitTicks: number;
  orbitPhase: number;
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

const SYLLABLES = ['ka', 'ri', 'to', 'ne', 'lu', 'ma', 'zo', 'xi', 've', 'ra', 'an', 'ul', 'te', 'os', 'mi', 'dar', 'kep', 'ler', 'sa', 'go'];

export function worldSystem_generate(seed: number): WorldSystem {
  const rng = worldSystem_rng(seed);
  const pick = rng.pick;
  const range = rng.range;
  const name = rng.name;

  const starHue = pick(4); // 0 red dwarf, 1 orange, 2 yellow, 3 white-blue
  const starColors = [0xff7a50, 0xffb060, 0xfff0c0, 0xd8e8ff];
  const bodies: WorldSystemBody[] = [
    { ...worldSystem_blank(), index: 0, kind: 'star', parent: -1, name: name(), size: worldSystem_starSize(seed, starHue), color: starColors[starHue], temperature: 3000 + starHue * 2000 },
  ];
  const planetCount = range(3, 5);
  for (let p = 0; p < planetCount; p++) {
    const orbitRadius = 500 + p * 350 + range(0, 150);
    const planet = worldSystem_planet(rng, name(), bodies.length, 0, orbitRadius, starHue, p);
    bodies.push(planet);
    const moons = pick(3) === 0 ? 1 : pick(4) === 0 ? 2 : 0;
    for (let m = 0; m < moons; m++) {
      const moon = worldSystem_planet(rng, name(), bodies.length, planet.index, 60 + m * 40 + range(0, 20), starHue, p);
      moon.kind = 'moon';
      moon.size = range(12, 16);
      moon.layers = 1;
      moon.seaPercent = 0;
      moon.air = 'none';
      moon.oxygen = 0;
      moon.breathable = false;
      bodies.push(moon);
    }
  }
  const candidates = bodies.filter((b) => b.kind === 'planet');
  return { bodies, landing: candidates[pick(candidates.length)].index };
}

/**
 * Position of a body at a tick, in z units (1/64 world unit; star at the origin). Integers. The orbit angle is fine
 * (gameTrig_angleAtFine), so bodies move a little every tick instead of jumping a table step every few seconds.
 */
export function worldSystem_position(system: WorldSystem, index: number, tick: number): [number, number, number] {
  const body = system.bodies[index];
  if (body.parent < 0) return [0, 0, 0];
  const base = worldSystem_position(system, body.parent, tick);
  const angle = gameTrig_angleAtFine(tick, body.orbitTicks, body.orbitPhase);
  const radius = body.orbitRadius * worldSystem_Z_PER_UNIT;
  const x = Math.floor((gameTrig_cosFine(angle) * radius) / gameTrig_ONE);
  const z = Math.floor((gameTrig_sinFine(angle) * radius) / gameTrig_ONE);
  return [base[0] + x, base[1] + Math.floor((z * worldSystem_tilt(index)) / 12), base[2] + z];
}

/** z units per world unit (positions are in z units). */
export const worldSystem_Z_PER_UNIT = 64;

/** A body's small out-of-plane offset (y += z × tilt / 12), so orbits don't all overlap in the sky. */
export function worldSystem_tilt(index: number): number {
  return (index % 3) - 1;
}

/** The planet's spin angle (1/4096 turns) at a tick: day and night. */
export function worldSystem_spin(system: WorldSystem, index: number, tick: number): number {
  const body = system.bodies[index];
  return gameTrig_angleAt(tick, body.dayTicks, body.orbitPhase);
}

interface WorldSystemRng {
  pick: (n: number) => number;
  range: (min: number, max: number) => number;
  name: () => string;
}

/** Draws in a fixed order from the seed: the order of calls decides the whole system. */
function worldSystem_rng(seed: number): WorldSystemRng {
  let serial = 0;
  const rng: WorldSystemRng = {
    pick: (n) => gameRandom_below(n, seed, 0, ++serial, gameRandom_PURPOSE.system),
    range: (min, max) => gameRandom_range(min, max, seed, 0, ++serial, gameRandom_PURPOSE.system),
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
): WorldSystemBody {
  const { pick, range } = rng;
  const size = range(16, 24);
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
    orbitTicks: 20 * 60 * (30 + range(0, 90)) * (parent === 0 ? 4 : 1),
    orbitPhase: pick(4096),
    dayTicks: 20 * 60 * range(3, 10),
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

/** Core interference by weight (one pick of 16): the worst planet is the rarest (assumption #79). */
const worldSystem_INTERFERENCE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3];

/** The star's drawn radius: its kind's base size scaled 55–170 % (assumption #26). Own stream, so other draws stay put. */
function worldSystem_starSize(seed: number, starHue: number): number {
  const base = 40 + starHue * 15;
  return Math.max(24, Math.floor((base * gameRandom_range(55, 170, seed, 1, 0, gameRandom_PURPOSE.system)) / 100));
}

function worldSystem_blank(): WorldSystemBody {
  return {
    index: 0, kind: 'planet', parent: 0, name: '', size: 20, orbitRadius: 0, orbitTicks: 0, orbitPhase: 0, dayTicks: 20 * 60 * 4,
    gravity: 1, gravityEvery: 1, air: 'none', oxygen: 0, breathable: false, temperature: 15, radiation: 0, seaPercent: 0, layers: 1,
    interference: 0, hue: 120, color: 0xffffff,
  };
}
