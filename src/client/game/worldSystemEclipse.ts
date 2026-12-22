// @file Eclipses a planet and its eclipse moon (its innermost) must be able to make (notes WORLD.md §12): seen from the
// planet's surface the moon covers the biggest sun, or seen from the moon's surface the planet covers minimumEclipse
// percent of that sun's width. Moons share their planet's orbit plane, so the moon crosses the sun once per orbit;
// a companion sun sits a little off that plane, which the check adds. True scale (the space view): a star's radius is its
// size, a planet's or moon's half its size; lengths in world units. Integers only.
import type { WorldSystem, WorldSystemBody, WorldSystemConfig } from './worldSystem';

/** A planet's eclipse moon (its innermost), or null. */
export function worldSystemEclipse_moon(system: WorldSystem, planet: WorldSystemBody): WorldSystemBody | null {
  return system.bodies.find((b) => b.kind === 'moon' && b.parent === planet.index) ?? null;
}

/** The planet's distance to the suns: its orbit, or the closest its slot allows while still open. */
function worldSystemEclipse_distance(system: WorldSystem, planet: WorldSystemBody, settings: WorldSystemConfig): number {
  const P = settings.planets;
  return planet.orbitRadius >= 0 ? planet.orbitRadius : system.push + P.firstOrbit + planet.slot * P.orbitStep + P.orbitJitter[0];
}

/** Whether a planet of size `planetSize` and its moon of `moonSize` at `moonOrbit` make an eclipse of the biggest sun. */
export function worldSystemEclipse_ok(
  system: WorldSystem, planet: WorldSystemBody, planetSize: number, moonSize: number, moonOrbit: number, settings: WorldSystemConfig,
): boolean {
  let sun: WorldSystemBody | null = null;
  for (const b of system.bodies) if (b.kind === 'star' && (!sun || b.size > sun.size)) sun = b;
  if (!sun) return true;
  const D = Math.max(1, worldSystemEclipse_distance(system, planet, settings));
  // How far the sun can sit off the moon's orbit plane (y = z × tilt / 12 through the system's center).
  const reach = sun.orbitRadius + Math.ceil(Math.sqrt(sun.centerX * sun.centerX + sun.centerZ * sun.centerZ));
  const off = planet.orbitTilt !== 0 ? Math.ceil(reach / 12) : 0;
  const S = sun.size;
  // Moon from the planet's surface: (m / 2) / (r − P / 2) ≥ (S + off) / D.
  if (moonSize * D >= (S + off) * (2 * moonOrbit - planetSize)) return true;
  // Planet from the moon's surface: (P / 2) / (r − m / 2) ≥ (minimumEclipse % of S + off) / D.
  const least = settings.moons.minimumEclipse ?? 80;
  return planetSize * D * 100 >= (least * S + 100 * off) * (2 * moonOrbit - moonSize);
}

/** Even sizes from min to max. */
function worldSystemEclipse_even(min: number, max: number): number[] {
  const out: number[] = [];
  for (let s = 2 * Math.ceil(min / 2); s <= max; s += 2) out.push(s);
  return out;
}

/**
 * Narrows a planet's or its eclipse moon's sizes to those that still allow the eclipse with the moon at its closest
 * orbit (firstOrbit) and the planet at its closest. Unchanged when the body has no eclipse to keep or nothing fits.
 */
export function worldSystemEclipse_sizes(system: WorldSystem, body: WorldSystemBody, sizes: number[], settings: WorldSystemConfig): number[] {
  const M = settings.moons;
  const P = settings.planets;
  const planet = body.kind === 'moon' ? system.bodies[body.parent] : body;
  const moon = worldSystemEclipse_moon(system, planet);
  if (!moon || (body.kind === 'moon' && moon !== body)) return sizes;
  const r = M.firstOrbit;
  let kept: number[];
  if (body === planet) {
    const worldSystemEclipse_moonSizes = (p: number) => (moon.size > 0 ? [moon.size] : worldSystemEclipse_even(M.size[0], Math.min(M.size[1], p - 2)));
    kept = sizes.filter((p) => worldSystemEclipse_moonSizes(p).some((m) => worldSystemEclipse_ok(system, planet, p, m, r, settings)));
  } else {
    const worldSystemEclipse_planetSizes = (m: number) => (planet.size > 0 ? [planet.size] : worldSystemEclipse_even(Math.max(P.size[0], m + 2), P.size[1]));
    kept = sizes.filter((m) => worldSystemEclipse_planetSizes(m).some((p) => worldSystemEclipse_ok(system, planet, p, m, r, settings)));
  }
  return kept.length > 0 ? kept : sizes;
}
