// @file Draws a robot part's half joint (renderRobotBuildHalf) in the part's own space: the joint's prisms side by side from its center, or only from the outside of a storage's shell, to the half's tip. Decisions 0032, 0034, 0039.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderRobotBuildHalf } from './renderRobotBuildHalf';
import { renderRobotBuildHalf_inside } from './renderRobotBuildHalf';
import type { RenderRobotPartFace } from './renderRobotPart';
import type { RenderRobotPlanJoint } from './renderRobotPlan';
import { renderShipStack_build } from './renderShipStack';

/** How deep a joint goes into a shell's wall, so no gap shows. */
const INTO = 0.01;

/** `hull`: the part's closed outside, where the half starts (a shell); none: it starts at the center. */
export function renderRobotJoint_half(joint: RenderRobotPlanJoint, half: RenderRobotBuildHalf, hull: readonly RenderRobotPartFace[] | undefined, material: THREE.Material): THREE.Mesh {
  const tip = new THREE.Vector3(...half.tip);
  const length = tip.length();
  const prisms = joint.prisms.map((p) => renderShipStack_build([{ y: 0, radius: joint.radius }, { y: Math.max(length, 1e-4), radius: joint.radius }], p.segments, () => 0).translate(p.x, 0, p.z));
  const geometry = prisms.length > 1 ? mergeGeometries(prisms) : prisms[0];
  geometry.clearGroups();
  const mesh = new THREE.Mesh(geometry, material);
  // Square to the half, its cross-section's up on `front`.
  const y = tip.divideScalar(length || 1);
  const side = new THREE.Vector3().crossVectors(y, new THREE.Vector3(...half.front)).normalize();
  mesh.setRotationFromMatrix(new THREE.Matrix4().makeBasis(side, y, new THREE.Vector3().crossVectors(side, y)));
  // Mirrored: its other half, seen from this end.
  mesh.scale.x = half.hand;
  mesh.updateMatrix();
  if (hull) renderRobotJoint_trim(geometry, mesh.matrix, y, length, hull);
  return mesh;
}

/** Every corner of the inner end slides along the half to the shell's outside, so that end lies flat on it. */
function renderRobotJoint_trim(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, along: THREE.Vector3, length: number, hull: readonly RenderRobotPartFace[]): void {
  const places = geometry.getAttribute('position');
  const way = along.toArray();
  for (let i = 0; i < places.count; i++) {
    if (places.getY(i) > length / 2) continue;
    const renderRobotJoint_span = (x: number, z: number) => renderRobotBuildHalf_inside(hull, new THREE.Vector3(x, 0, z).applyMatrix4(matrix).toArray(), way);
    // A corner that misses the shell ends where the half's middle line does.
    const span = renderRobotJoint_span(places.getX(i), places.getZ(i)) ?? renderRobotJoint_span(0, 0);
    if (span) places.setY(i, Math.min(span[1] - INTO, length));
  }
  places.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
