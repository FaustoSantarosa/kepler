// @file The run's solar system from the seed, in a fixed order (notes WORLD.md §1, §11): suns, planet and moon counts,
// each body's free values (year, day, phase, colors, moon orbits), axial tilt and tidal lock; then the first body (it
// gets a habitable zone) and the second (an atmosphere) are picked, and every planet's and moon's physics is rolled
// (worldBodyRoll) in that order: first, second, the rest by index. Sizes and planet orbits come from those rolls.
// Last: the landing planet and each body's radiation (more without air). Integers only. Same seed, same system.
import type { WorldBodyConfig, WorldBodyNeed } from './worldBody';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyFit_list, worldBodyFit_pick, worldBodyFit_slotReaches, worldBodyFit_sunHeat } from './worldBodyFit';
import { worldBodyRoll_body } from './worldBodyRoll';
import type { WorldSystem, WorldSystemBody, WorldSystemConfig, WorldSystemConfigBodies, WorldSystemRng } from './worldSystem';
import {
  worldSystem_CONFIG, worldSystem_INTERFERENCE, worldSystem_axisTilt, worldSystem_blank, worldSystem_orbitTilt, worldSystem_rng,
  worldSystem_spinTicks, worldSystem_starSize, worldSystem_tideLock,
} from './worldSystem';
import { worldSystemEclipse_moon, worldSystemEclipse_ok } from './worldSystemEclipse';
import { worldSystemSuns_COLORS, worldSystemSuns_companion, worldSystemSuns_count, worldSystemSuns_hueOf, worldSystemSuns_place } from './worldSystemSuns';

const COLORS = [0xc2a37a, 0x7aa0c2, 0xa7c27a, 0xc27a7a, 0x9a8ac8, 0xd0d0d0];

export function worldSystemRoll_generate(seed: number, settings: WorldSystemConfig = worldSystem_CONFIG, bodySettings: WorldBodyConfig = worldBody_CONFIG): WorldSystem {
  const rng = worldSystem_rng(seed, 0);
  const starHue = rng.pick(4); // 0 red dwarf, 1 orange, 2 yellow, 3 white-blue
  const star: WorldSystemBody = {
    ...worldSystem_blank(), index: 0, kind: 'star', parent: -1, size: worldSystem_starSize(seed, starHue, settings),
    color: worldSystemSuns_COLORS[starHue], temperature: 3000 + starHue * 2000,
  };
  // Companion suns: their own stream.
  const sunRng = worldSystem_rng(seed, 2);
  const companions: WorldSystemBody[] = [];
  const taken = [starHue];
  for (let s = worldSystemSuns_count(sunRng, settings); s > 1; s--) {
    const sun = worldSystemSuns_companion(sunRng, settings, worldSystem_blank(), taken);
    taken.push(worldSystemSuns_hueOf(sun));
    companions.push(sun);
  }
  const reach = worldSystemSuns_place(sunRng, settings, [star, ...companions]);

  const P = settings.planets;
  const M = settings.moons;
  const planetCount = rng.range(P.count[0], P.count[1]);
  const moonCounts: number[] = [];
  // Moons per planet by weight, narrowed so the planets left can still bring the system to minMoons (at most 2 each).
  const weights = M.countWeights ?? [6, 4, 2];
  for (let p = 0; p < planetCount; p++) {
    const short = (M.minMoons ?? 2) - moonCounts.reduce((sum, c) => sum + c, 0) - 2 * (planetCount - 1 - p);
    const counts = weights.flatMap((w, c) => (c >= short ? new Array<number>(Math.max(0, w)).fill(c) : []));
    moonCounts.push(counts.length > 0 ? counts[rng.pick(counts.length)] : 2);
  }

  // Every body's free values; sizes (0) and planet orbits (-1) stay open for its physics roll.
  const bodies: WorldSystemBody[] = [star];
  for (let p = 0; p < planetCount; p++) {
    const planet = worldSystemRoll_free(rng, bodies.length, 0, P, P.orbitMinutesPerOrder * p);
    planet.slot = p;
    planet.orbitRadius = -1;
    planet.orbitTilt = worldSystem_orbitTilt(planet.index);
    bodies.push(planet);
    for (let m = 0; m < moonCounts[p]; m++) {
      const moon = worldSystemRoll_free(rng, bodies.length, planet.index, M, 0);
      moon.kind = 'moon';
      // The innermost (eclipse) moon's distance waits for both sizes (worldSystemEclipse); it is drawn last.
      moon.orbitRadius = m === 0 ? M.firstOrbit : M.firstOrbit + m * M.orbitStep + rng.range(M.orbitJitter[0], M.orbitJitter[1]);
      moon.orbitTilt = planet.orbitTilt;
      bodies.push(moon);
    }
  }
  // Companion suns go last, so every planet and moon keeps its index whatever the number of suns.
  for (const sun of companions) bodies.push({ ...sun, index: bodies.length });
  for (const body of bodies) {
    body.axisTilt = worldSystem_axisTilt(seed, body, settings);
    body.spinPhase = body.orbitPhase;
    worldSystem_tideLock(seed, body, bodies, settings);
  }

  const suns = bodies.filter((b) => b.kind === 'star');
  const system: WorldSystem = {
    seed, bodies, landing: 0, push: Math.max(0, reach - star.size), heat: worldBodyFit_sunHeat(suns, bodySettings), first: -1, second: -1,
    values: bodies.map(() => null),
  };
  // The first body: one whose slot can reach the temperate band (with the config's numbers, at least one always can).
  const others = bodies.filter((b) => b.kind !== 'star');
  const reaching = others.filter((b) => worldBodyFit_slotReaches(system, b, bodySettings, settings));
  const pool = reaching.length > 0 ? reaching : others;
  system.first = pool[rng.pick(pool.length)].index;
  const rest = others.filter((b) => b.index !== system.first);
  system.second = rest.length > 0 ? rest[rng.pick(rest.length)].index : -1;
  const order = [system.first, ...(system.second >= 0 ? [system.second] : []), ...rest.filter((b) => b.index !== system.second).map((b) => b.index)];
  for (const index of order) {
    const need: WorldBodyNeed = index === system.first ? 'habitable' : index === system.second ? 'air' : null;
    system.values[index] = worldBodyRoll_body(system, index, need, bodySettings, settings);
  }
  // A held moon's shadow takes its size, known only once the moon is rolled (it only adds mild cells to its planet).
  for (const values of system.values) {
    if (values && values.shadowMoon >= 0) values.shadowRadius = Math.min(values.surfaceRadius - 1, bodies[values.shadowMoon].size * 5);
  }

  const planets = bodies.filter((b) => b.kind === 'planet');
  // Each eclipse moon's distance, narrowed to those that make the eclipse (the sizes kept the closest one possible).
  for (const planet of planets) {
    const moon = worldSystemEclipse_moon(system, planet);
    if (!moon) continue;
    const jitters = worldBodyFit_list(M.orbitJitter[0], M.orbitJitter[1]).filter((j) => worldSystemEclipse_ok(system, planet, planet.size, moon.size, M.firstOrbit + j, settings));
    moon.orbitRadius = M.firstOrbit + worldBodyFit_pick(rng.pick, jitters, M.orbitJitter[0]);
  }
  system.landing = planets[rng.pick(planets.length)].index;
  for (const body of others) body.radiation = system.values[body.index]?.air ? rng.range(0, 4) : rng.range(2, 7);
  return system;
}

/** A planet's or moon's free values (orbit size and the body's size come later). */
function worldSystemRoll_free(rng: WorldSystemRng, index: number, parent: number, ranges: WorldSystemConfigBodies, extraMinutes: number): WorldSystemBody {
  const orbitTicks = 20 * 60 * (rng.range(ranges.orbitMinutes[0], ranges.orbitMinutes[1]) + extraMinutes);
  const orbitPhase = rng.pick(4096);
  const dayTicks = worldSystem_spinTicks(20 * 60 * rng.range(ranges.dayMinutes[0], ranges.dayMinutes[1]), parent === 0 ? orbitTicks : 0);
  return {
    ...worldSystem_blank(),
    index, kind: 'planet', parent, size: 0, orbitTicks, orbitPhase, dayTicks,
    interference: worldSystem_INTERFERENCE[rng.pick(worldSystem_INTERFERENCE.length)],
    hue: rng.pick(360),
    color: COLORS[rng.pick(COLORS.length)],
  };
}
