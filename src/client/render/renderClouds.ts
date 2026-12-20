// @file Low-poly clouds: puffs of flattened icosahedrons floating over the planet, drifting slowly and casting shadows.
//
// Drawing only (they do not touch the rules): placed from a seed so every crew member sees the same sky.
import * as THREE from 'three';

export interface RenderCloudsLook {
  /** How many clouds (0 = clear sky). */
  count: number;
  /** Any integer: the same seed gives the same clouds. */
  seed: number;
  /** Height above the planet's radius (world units). */
  altitude: number;
  color: number;
}

/** Degrees per second the cloud shell turns. */
const DRIFT = 0.6;

let group: THREE.Group | null = null;
let axis = new THREE.Vector3(0, 1, 0);

/** Builds the clouds for a planet (replacing the previous ones). */
export function renderClouds_build(parent: THREE.Object3D, radius: number, look: RenderCloudsLook | null): void {
  if (group) parent.remove(group);
  group = null;
  if (!look || look.count <= 0) return;
  let seed = (Math.abs(look.seed) % 2147483646) + 1;
  const renderClouds_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: look.color, flatShading: true, roughness: 1, emissive: look.color, emissiveIntensity: 0.04 });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < look.count; i++) {
    const cloud = new THREE.Group();
    const size = 0.7 + renderClouds_rand() * 1.1;
    const puffs = 3 + Math.floor(renderClouds_rand() * 4);
    for (let p = 0; p < puffs; p++) {
      const mesh = new THREE.Mesh(puff, material);
      const r = size * (0.45 + renderClouds_rand() * 0.4);
      mesh.scale.set(r, r * 0.6, r);
      mesh.position.set((p - puffs / 2) * size * 0.55, renderClouds_rand() * size * 0.25, (renderClouds_rand() - 0.5) * size * 0.6);
      mesh.castShadow = true;
      cloud.add(mesh);
    }
    const up = new THREE.Vector3(renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1).normalize();
    cloud.position.copy(up).multiplyScalar(radius + look.altitude + renderClouds_rand() * 1.5);
    cloud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    cloud.rotateY(renderClouds_rand() * Math.PI * 2);
    group.add(cloud);
  }
  axis = new THREE.Vector3(renderClouds_rand() - 0.5, 1, renderClouds_rand() - 0.5).normalize();
  parent.add(group);
}

/** Each frame: the clouds drift around the planet. */
export function renderClouds_update(dt: number): void {
  if (group) group.rotateOnAxis(axis, THREE.MathUtils.degToRad(DRIFT) * dt);
}
