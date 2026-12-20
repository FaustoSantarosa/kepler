// @file Jetpack gas: small spheres puffed out of firing thrusters (renderLights_firing) that grow, push out, slow down, shrink and disappear. Drawing only; one instanced mesh.
//
// Shaded like the clouds (renderClouds_gasMaterial): each puff's normals point away from the middle of its plume (the
// puffs of one thruster), so a plume reads as one soft mass.
import * as THREE from 'three';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderLights_firing } from './renderLights';

/** Most puffs alive at once; puffs per second per thruster. */
const MAX = 240;
const RATE = 45;
/** A puff's life (seconds), biggest radius and push-out speed (units, units/s, for a jetpack drawn at size 1) and how fast it slows (per second). */
const LIFE: [number, number] = [0.45, 0.75];
const SIZE: [number, number] = [0.04, 0.085];
const SPEED: [number, number] = [1.1, 1.8];
const DRAG = 3.5;
/** Sideways spread of the push-out (units/s). */
const SPREAD = 0.35;

interface RenderGasPuff {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  /** The thruster disc it came from (its plume). */
  source: THREE.Object3D;
}

let mesh: THREE.InstancedMesh | null = null;
const puffs: RenderGasPuff[] = [];
/** Fractional puffs owed per thruster (keyed by its disc). */
const owed = new WeakMap<THREE.Object3D, number>();
const scratch = new THREE.Matrix4();
const one = new THREE.Quaternion();
const scale = new THREE.Vector3();
const toLocal = new THREE.Quaternion();
const out = new THREE.Vector3();

/** Puffs live in `parent`'s frame (the things' frame, which turns with the planet). */
export function renderGas_init(parent: THREE.Object3D): void {
  if (mesh) mesh.removeFromParent();
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  geometry.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3));
  mesh = new THREE.InstancedMesh(geometry, renderClouds_gasMaterial(0xeef1f5, 0.85), MAX);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  parent.add(mesh);
  puffs.length = 0;
}

/** Each frame: new puffs from every firing thruster, then every puff moves, grows or shrinks. */
export function renderGas_update(dt: number): void {
  if (!mesh?.parent || dt <= 0) return;
  const parent = mesh.parent;
  parent.updateMatrixWorld();
  parent.getWorldQuaternion(toLocal).invert();
  for (const disc of renderLights_firing()) {
    let due = (owed.get(disc) ?? Math.random()) + RATE * Math.min(dt, 0.1);
    disc.updateWorldMatrix(true, false);
    out.set(0, 0, 1).transformDirection(disc.matrixWorld).applyQuaternion(toLocal); // the disc faces out of the thruster
    const size = disc.getWorldScale(scale).x; // puffs keep in proportion with the drawn jetpack (worn: 0.7)
    while (due >= 1 && puffs.length < MAX) {
      due -= 1;
      const at = parent.worldToLocal(disc.getWorldPosition(new THREE.Vector3()));
      const velocity = out.clone().multiplyScalar(renderGas_between(SPEED) * size);
      velocity.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(SPREAD * 2 * size));
      puffs.push({ at, velocity, age: Math.random() * dt, life: renderGas_between(LIFE), size: renderGas_between(SIZE) * size, source: disc });
    }
    owed.set(disc, due);
  }
  const slow = Math.exp(-DRAG * dt);
  let alive = 0;
  for (const puff of puffs) {
    puff.age += dt;
    if (puff.age >= puff.life) continue;
    puff.at.addScaledVector(puff.velocity, dt);
    puff.velocity.multiplyScalar(slow);
    const t = puff.age / puff.life;
    scale.setScalar(puff.size * Math.sin(Math.PI * t) ** 0.6); // grows fast, shrinks away
    mesh.setMatrixAt(alive, scratch.compose(puff.at, one, scale));
    puffs[alive++] = puff;
  }
  puffs.length = alive;
  mesh.count = alive;
  mesh.instanceMatrix.needsUpdate = true;
  renderGas_centers(mesh.geometry.getAttribute('center') as THREE.InstancedBufferAttribute);
}

/** Each puff's plume middle: the average place of the puffs from the same thruster. */
function renderGas_centers(centers: THREE.InstancedBufferAttribute): void {
  const sums = new Map<THREE.Object3D, { at: THREE.Vector3; n: number }>();
  for (const puff of puffs) {
    const sum = sums.get(puff.source) ?? { at: new THREE.Vector3(), n: 0 };
    sum.at.add(puff.at);
    sum.n++;
    sums.set(puff.source, sum);
  }
  for (const sum of sums.values()) sum.at.divideScalar(sum.n);
  puffs.forEach((puff, i) => {
    const middle = (sums.get(puff.source) as { at: THREE.Vector3 }).at;
    centers.setXYZ(i, middle.x, middle.y, middle.z);
  });
  centers.needsUpdate = true;
}

function renderGas_between([low, high]: [number, number]): number {
  return low + Math.random() * (high - low);
}
