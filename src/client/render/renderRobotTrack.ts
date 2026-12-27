// @file A tank track around a robot's wheels: a still band, and treads that run around it as the robot rolls.
import * as THREE from 'three';

/** Between two treads, about, × the wheels' radius. */
const PITCH = 0.45;

/**
 * The treads of one or two tracks (`sides`: the middle of each across the unit) along a closed outline, counterclockwise.
 * `roll` moves them by how far the robot rolled toward its +x, in part units.
 */
export function renderRobotTrack_build(outline: readonly [number, number][], sides: readonly number[], width: number, height: number, radius: number, material: THREE.Material): { mesh: THREE.InstancedMesh; roll: (distance: number) => void } {
  const lengths = outline.map(([x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length];
    return Math.hypot(nx - x, ny - y);
  });
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const count = Math.max(6, Math.round(total / (PITCH * radius)));
  const pitch = total / count;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(pitch * 0.5, height, width), material, count * sides.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const place = new THREE.Object3D();
  let phase = 0;
  const renderRobotTrack_roll = (distance: number) => {
    // Its lowest side goes back while the robot goes forward: clockwise. Every tread is alike, so one pitch is a full turn.
    phase = (((phase - distance) % pitch) + pitch) % pitch;
    let [edge, passed] = [0, 0];
    for (let i = 0; i < count; i++) {
      const at = phase + i * pitch;
      while (edge < outline.length - 1 && passed + lengths[edge] < at) passed += lengths[edge++];
      const [a, b] = [outline[edge], outline[(edge + 1) % outline.length]];
      const share = (at - passed) / lengths[edge];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      // The outline is the treads' outer side.
      place.position.set(a[0] + (b[0] - a[0]) * share - (Math.sin(angle) * height) / 2, a[1] + (b[1] - a[1]) * share + (Math.cos(angle) * height) / 2, 0);
      place.rotation.z = angle;
      sides.forEach((z, side) => {
        place.position.z = z;
        place.updateMatrix();
        mesh.setMatrixAt(side * count + i, place.matrix);
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  renderRobotTrack_roll(0);
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return { mesh, roll: renderRobotTrack_roll };
}
