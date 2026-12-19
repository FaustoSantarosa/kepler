// @file Small vector math for moving on a sphere. Pure functions, no state, no libraries.
import type { PeerProtocolVec3 } from '../../shared/peerProtocol';

export type PlanetMathVec3 = PeerProtocolVec3;

export function planetMath_add(a: PlanetMathVec3, b: PlanetMathVec3): PlanetMathVec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function planetMath_scale(v: PlanetMathVec3, s: number): PlanetMathVec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function planetMath_dot(a: PlanetMathVec3, b: PlanetMathVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function planetMath_cross(a: PlanetMathVec3, b: PlanetMathVec3): PlanetMathVec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function planetMath_normalize(v: PlanetMathVec3): PlanetMathVec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return planetMath_scale(v, 1 / length);
}

/** Rotates v around a unit-length axis by angle radians (Rodrigues' formula). */
export function planetMath_rotate(v: PlanetMathVec3, axis: PlanetMathVec3, angle: number): PlanetMathVec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const parallel = planetMath_scale(axis, planetMath_dot(axis, v) * (1 - cos));
  return planetMath_add(planetMath_add(planetMath_scale(v, cos), planetMath_scale(planetMath_cross(axis, v), sin)), parallel);
}

/** Removes the part of `forward` that points away from the surface, so it lies flat on it. */
export function planetMath_flatten(forward: PlanetMathVec3, up: PlanetMathVec3): PlanetMathVec3 {
  return planetMath_normalize(planetMath_add(forward, planetMath_scale(up, -planetMath_dot(forward, up))));
}

/** A random unit vector, uniform over the sphere. */
export function planetMath_randomDirection(): PlanetMathVec3 {
  const z = Math.random() * 2 - 1;
  const angle = Math.random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(angle), r * Math.sin(angle), z];
}
