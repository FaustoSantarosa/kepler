// @file A thing's outline as seen from one side, by height: where a laser standing there hits it (renderRobotCraft).
import * as THREE from 'three';

const SLICES = 24;

export interface RenderCraftOutline {
  /** The object's lowest and highest points (its own space). */
  low: number;
  high: number;
  /** Toward the laser, and to its side (its own space, level). */
  toward: THREE.Vector3;
  side: THREE.Vector3;
  /** Per slice, bottom to top: how far it reaches to each side, and toward the laser. */
  slices: { left: number; right: number; near: number }[];
}

/** `from`: where the laser is, level (the object's own space; its matrices are up to date). */
export function renderCraftOutline_make(object: THREE.Object3D, from: THREE.Vector3): RenderCraftOutline {
  const toward = from.lengthSq() > 1e-8 ? from.clone().normalize() : new THREE.Vector3(0, 0, 1);
  const side = new THREE.Vector3(toward.z, 0, -toward.x);
  const back = object.matrixWorld.clone().invert();
  const points: THREE.Vector3[] = [];
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noBounds) return; // not a glow
    const to = back.clone().multiply(mesh.matrixWorld);
    const corners = mesh.geometry.getAttribute('position');
    for (let i = 0; i < corners.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(corners, i).applyMatrix4(to));
  });
  let [low, high] = [Infinity, -Infinity];
  for (const p of points) [low, high] = [Math.min(low, p.y), Math.max(high, p.y)];
  if (points.length === 0) [low, high] = [0, 0.1];
  const slices = Array.from({ length: SLICES }, () => ({ left: Infinity, right: -Infinity, near: -Infinity }));
  for (const p of points) {
    const slice = slices[Math.min(SLICES - 1, Math.floor(((p.y - low) / Math.max(high - low, 1e-6)) * SLICES))];
    const across = p.dot(side);
    slice.left = Math.min(slice.left, across);
    slice.right = Math.max(slice.right, across);
    slice.near = Math.max(slice.near, p.dot(toward));
  }
  // A slice between two rows of corners has none of its own: as the ones around it.
  const full = slices.flatMap((slice, i) => (slice.right >= slice.left ? [i] : []));
  slices.forEach((slice, i) => {
    if (slice.right >= slice.left) return;
    const below = full.filter((k) => k < i).pop() ?? full[0];
    const above = full.find((k) => k > i) ?? below;
    if (below === undefined) return void Object.assign(slice, { left: 0, right: 0, near: 0 });
    const share = above > below ? (i - below) / (above - below) : 0;
    for (const key of ['left', 'right', 'near'] as const) slice[key] = slices[below][key] + (slices[above][key] - slices[below][key]) * share;
  });
  return { low, high, toward, side, slices };
}

/** The point hit at this height (the object's own space): `across` −1 its one edge … 1 the other. */
export function renderCraftOutline_at(outline: RenderCraftOutline, height: number, across: number): THREE.Vector3 {
  const { low, high, toward, side, slices } = outline;
  const slice = slices[Math.min(SLICES - 1, Math.max(0, Math.floor(((height - low) / Math.max(high - low, 1e-6)) * SLICES)))];
  // Rounder things are nearer in their middle: an ellipse between the edges.
  const middle = (slice.left + slice.right) / 2;
  const reach = ((slice.right - slice.left) / 2) * 0.9;
  return new THREE.Vector3(0, height, 0).addScaledVector(side, middle + across * reach).addScaledVector(toward, slice.near * Math.sqrt(1 - 0.75 * across * across));
}
