// @file Rolls one planet's or moon's physical values (notes WORLD.md §7, §11), always in the same order: core material,
// the "has air" die, core radius, size, gravity-magnetism, caves follow, air, pressure, orbit, temperature, ocean, holes.
// A body with a need (a habitable zone, or an atmosphere) narrows each range to the values that keep the need possible
// (worldBodyFit); it never re-rolls. Sizes and orbits are set on the system's bodies: a moon is smaller than its planet
// and shares its planet's orbit. Integers only; lengths in r10.
import type { WorldBodyConfig, WorldBodyNeed, WorldBodyValues } from './worldBody';
import { worldBody_AIRS, worldBody_CORES, worldBody_LIQUIDS, worldBody_chance, worldBody_hotSide, worldBody_rng } from './worldBody';
import {
  worldBodyFit_fromDistance, worldBodyFit_gravity, worldBodyFit_heatJitters, worldBodyFit_list, worldBodyFit_mildCells,
  worldBodyFit_orbitJitters, worldBodyFit_pick, worldBodyFit_radii, worldBodyFit_swingDamp, worldBodyFit_swingDay,
} from './worldBodyFit';
import type { WorldSystem, WorldSystemBody, WorldSystemConfig } from './worldSystem';
import { worldSystem_axisTilt } from './worldSystem';
import { worldSystemEclipse_sizes } from './worldSystemEclipse';

/** The even sizes a body may have: its stage's range, a moon under its planet's size, a planet over its moons', an eclipse kept possible. */
function worldBodyRoll_sizes(system: WorldSystem, body: WorldSystemBody, systemSettings: WorldSystemConfig): number[] {
  const [min, max] = (body.kind === 'moon' ? systemSettings.moons : systemSettings.planets).size;
  let low = 2 * Math.ceil(min / 2);
  let high = 2 * Math.floor(max / 2);
  if (body.kind === 'moon') {
    const planet = system.bodies[body.parent];
    if (planet.size > 0) high = Math.min(high, planet.size - 2);
  } else {
    for (const moon of system.bodies) if (moon.kind === 'moon' && moon.parent === body.index && moon.size > 0) low = Math.max(low, moon.size + 2);
  }
  const out: number[] = [];
  for (let s = low; s <= high; s += 2) out.push(s);
  return worldSystemEclipse_sizes(system, body, out, systemSettings);
}

/** Rolls a body's values, sets its size (and its planet's orbit when still open) on the system. */
export function worldBodyRoll_body(system: WorldSystem, index: number, need: WorldBodyNeed, settings: WorldBodyConfig, systemSettings: WorldSystemConfig): WorldBodyValues {
  const body = system.bodies[index];
  const kind = body.kind === 'moon' ? 'moon' : 'planet';
  const rng = worldBody_rng(system.seed, index, 0);
  const below = rng.below;
  const S = settings;
  const ranges = kind === 'moon' ? S.moons : S.planets;
  const sizes = worldBodyRoll_sizes(system, body, systemSettings);
  const radii = worldBodyFit_list(ranges.coreRadius[0], ranges.coreRadius[1]);
  const worldBodyRoll_fits = (density: number, coreRadius: number, size: number) => worldBodyFit_radii(need, size * 5, coreRadius, density, S);

  // Core material, then the "has air" die (a need takes it under the chance at the threshold), core radius, size.
  const core = worldBodyFit_pick(below, worldBody_CORES.filter((c) => radii.some((r) => sizes.some((s) => worldBodyRoll_fits(S.core[c], r, s)))), worldBody_CORES[0]);
  const density = S.core[core];
  const A = S.atmosphere;
  const airDie = below(need ? Math.max(1, A.chanceAtMin) : 100);
  const coreRadius = worldBodyFit_pick(below, radii.filter((r) => sizes.some((s) => worldBodyRoll_fits(density, r, s))), radii[0]);
  body.size = worldBodyFit_pick(below, sizes.filter((s) => worldBodyRoll_fits(density, coreRadius, s)), sizes[0] ?? body.size);
  const surfaceRadius = body.size * 5;
  const surfaceMaterial = below(Math.max(1, S.core.surfaceMaterials));
  const lavaWorld = surfaceRadius < coreRadius;
  const islandPercent = lavaWorld ? rng.range(S.core.lavaIslandPercent[0], S.core.lavaIslandPercent[1]) : 0;
  const gravityMagnetism = worldBodyFit_gravity(surfaceRadius, coreRadius, density, S);
  const gravityStep = S.gravity.steps.filter((step) => gravityMagnetism >= step).length;
  const C = S.caves;
  const caves = surfaceRadius - coreRadius >= C.margin;

  // Air: a habitable body without caves can only have its zone outside, in oxygen.
  const hasAir = airDie < worldBody_chance(gravityMagnetism, A.minGravity, A.fullGravity, A.chanceAtMin);
  const air = !hasAir ? null : worldBodyFit_pick(below, need === 'habitable' && !caves ? (['oxygen'] as const) : worldBody_AIRS, 'oxygen');
  const airDensity = air ? A[air] : 0;
  // A habitable body without caves keeps its day/night swing under swingCap (a larger, denser air).
  const hotSide = worldBody_hotSide(system, body);
  const worldBodyRoll_calm = (h: number) => worldBodyFit_swingDay(worldBodyFit_swingDamp(Math.floor((airDensity * h * A.heightScale) / Math.max(1, A.densityDivisor)), h, S), hotSide, S) <= S.temperature.swingCap;
  const bases = worldBodyFit_list(A.height[0], A.height[1]);
  const airBase = air ? worldBodyFit_pick(below, need === 'habitable' && !caves ? bases.filter(worldBodyRoll_calm) : bases, A.height[1]) : 0;
  const airHeight = air ? airBase * A.heightScale + A.heightLift : 0;
  // Its own stream: added later, it must not shift any other roll.
  const airMorph = air ? worldBody_rng(system.seed, index, 2).range(A.morph[0], A.morph[1]) : 0;
  const pressure = air ? Math.floor((airDensity * (airHeight - A.heightLift)) / Math.max(1, A.densityDivisor)) : 0;

  // Orbit (a moon's is its planet's, rolled by whichever of them comes first) and temperature from distance.
  const planet = kind === 'moon' ? system.bodies[body.parent] : body;
  const P = systemSettings.planets;
  if (planet.orbitRadius < 0) {
    const jitter = worldBodyFit_pick(below, worldBodyFit_orbitJitters(system, planet, need, S, systemSettings), P.orbitJitter[0]);
    planet.orbitRadius = system.push + P.firstOrbit + planet.slot * P.orbitStep + jitter;
  }
  const heatJitter = worldBodyFit_pick(below, worldBodyFit_heatJitters(system, planet.orbitRadius, need, S, systemSettings), 0);
  const fromDistance = worldBodyFit_fromDistance(system, planet.orbitRadius, heatJitter, S, systemSettings);
  const T = S.temperature;
  const dampPercent = Math.floor((100 * T.dampPressure) / (T.dampPressure + pressure));
  const baseTemperature = T.denseMean + Math.trunc(((fromDistance - T.denseMean) * dampPercent) / 100);
  const shadowMoon = kind === 'planet' && body.tideLocked && body.lockedMoon >= 0 ? body.lockedMoon : -1;
  const shadowRadius = shadowMoon >= 0 ? Math.min(surfaceRadius - 1, system.bodies[shadowMoon].size * 5) : 0;
  // Swings: day/night, and seasons from the axial tilt (a moon's rolled tilt, even when locked: its seasons follow its
  // orbit round its planet), both damped by the air.
  const swingDamp = worldBodyFit_swingDamp(pressure, airBase, S);
  const swingDay = worldBodyFit_swingDay(swingDamp, hotSide, S);
  const tiltRange = (kind === 'moon' ? systemSettings.moons : systemSettings.planets).axisTiltDegrees;
  const tilt = kind === 'moon' ? worldSystem_axisTilt(system.seed, body, systemSettings) : body.axisTilt;
  const maxTilt = Math.max(1, Math.floor((tiltRange[1] * 4096) / 360));
  const swingSeason = Math.trunc((T.season * Math.min(tilt, maxTilt) * swingDamp) / (maxTilt * 100));

  const values: WorldBodyValues = {
    index, kind, surfaceRadius, coreRadius, core, density, surfaceMaterial, lavaWorld, islandPercent, gravityMagnetism, gravityStep,
    air, airDensity, airBase, airHeight, airMorph, pressure, ocean: null, oceanLevelPercent: 0, oceanLevel: 0, caves, holes: 0, stalactites: 'smooth',
    hotSide, shadowMoon, shadowRadius, baseTemperature, dampPercent, swingDay, swingSeason, need,
  };

  // Ocean: a body with caves keeps dry ground (an entry); a habitable one leaves a mild cell dry (fewer sea cells).
  const O = S.ocean;
  const low = surfaceRadius - (ranges.groundRange >> 1);
  const top = surfaceRadius + airBase - O.airGap;
  const bottom = coreRadius + O.coreGap;
  const worldBodyRoll_level = (drawn: number) => {
    const capped = hotSide !== 0 ? Math.min(95, drawn) : drawn;
    const radius = Math.max(bottom, Math.min(top, low + Math.floor((capped * ranges.groundRange) / 100)));
    return { radius, percent: Math.floor(((radius - low) * 100) / Math.max(1, ranges.groundRange)) };
  };
  const cells = need === 'habitable' ? worldBodyFit_mildCells(values, body.size, S) : 0;
  const grid = body.size * body.size * 10 + 2;
  const levels = worldBodyFit_list(O.levelPercent[0], O.levelPercent[1]).filter((drawn) => {
    const { percent } = worldBodyRoll_level(drawn);
    if (percent <= 0 || top < bottom) return true; // no sea after all
    if ((caves || need === 'habitable') && percent >= 100) return false;
    return need !== 'habitable' || Math.floor((grid * percent) / 100) < cells;
  });
  const oceanDie = below(100);
  if (!lavaWorld && levels.length > 0 && oceanDie < worldBody_chance(pressure, O.minPressure, O.fullPressure, O.chanceAtMin)) {
    const liquid = worldBody_LIQUIDS[below(worldBody_LIQUIDS.length)];
    const { radius, percent } = worldBodyRoll_level(worldBodyFit_pick(below, levels, levels[0]));
    if (percent > 0 && top >= bottom) {
      values.ocean = liquid;
      values.oceanLevel = radius;
      values.oceanLevelPercent = percent;
    }
  }

  values.holes = caves ? 1 + rng.range(0, Math.floor(surfaceRadius / Math.max(1, C.holesRadius))) : 0;
  values.stalactites = below(2) === 0 ? 'smooth' : 'pointy';
  return values;
}
