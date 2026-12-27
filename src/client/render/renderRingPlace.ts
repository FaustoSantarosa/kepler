// @file Every ring of the solar system, each frame: in space where it is; in the sky seen from the ground (of its own body
// or another) around its body as drawn there (renderSky). Built from the orbit data, so a ring needs no body: it stays
// when its body loses its air or is destroyed.
import * as THREE from 'three';
import type { RenderOrbitsInput } from './renderOrbits';
import { renderOrbits_position, renderOrbits_ringAxis, renderOrbits_ringScale, renderOrbits_skyTurn } from './renderOrbits';
import type { RenderRingLook } from './renderRing';
import { renderRing_build, renderRing_free, renderRing_light } from './renderRing';
import { renderSky_closer, renderSky_radius } from './renderSky';

const built = new Map<RenderRingLook, THREE.Group>();
const UP = new THREE.Vector3(0, 1, 0);
const AXIS = new THREE.Vector3();
const TO_SUN = new THREE.Vector3();
const SKY = new THREE.Quaternion();

/** `frameTick`: the space view's frame (renderOrbits_sky); null = on the ground. */
export function renderRingPlace_frame(parent: THREE.Object3D, orbits: RenderOrbitsInput, t: number, frameTick: number | null, sunColor: THREE.Color): void {
  const wanted = new Set(orbits.bodies.map((body) => body.ring));
  for (const [look, group] of built) {
    if (wanted.has(look)) continue;
    renderRing_free(group);
    built.delete(look);
  }
  if (!orbits.bodies.some((body) => body.ring)) return;
  const here = renderOrbits_position(orbits, orbits.here, t);
  renderOrbits_skyTurn(orbits, t, frameTick, SKY);
  for (const body of orbits.bodies) {
    if (!body.ring) continue;
    let group = built.get(body.ring);
    if (!group) {
      group = renderRing_build(body.ring, body.size / 2);
      built.set(body.ring, group);
      parent.add(group);
    }
    const at = renderOrbits_position(orbits, body.index, t);
    group.position.set(at[0] - here[0], at[1] - here[1], at[2] - here[2]);
    const d = group.position.length();
    let closer = 1;
    let scale = 1;
    if (frameTick === null && body.index !== orbits.here) {
      const family = renderOrbits_ringScale(orbits, body.index, t);
      closer = family || renderSky_closer(d);
      scale = family || renderSky_radius(body.size, d, body.ring.crowns[body.ring.crowns.length - 1][1] / 10) / (body.size / 2);
    }
    group.position.multiplyScalar(closer).applyQuaternion(SKY);
    group.scale.setScalar(scale);
    group.quaternion.setFromUnitVectors(UP, renderOrbits_ringAxis(orbits, body.index, t, AXIS)).premultiply(SKY);
    renderRing_light(group, TO_SUN.set(-at[0], -at[1], -at[2]).normalize().applyQuaternion(SKY), sunColor, body.gone ? 1e-3 : body.size / 2);
  }
}
