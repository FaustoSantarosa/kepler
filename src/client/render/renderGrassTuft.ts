// @file One grass tuft's place on its cell (from a hash, the same in every browser) and a grass kind's two materials.
import * as THREE from 'three';
import type { RenderGrassShapeKind } from './renderGrassShape';
import { renderGrassWind_apply, renderGrassWind_sway } from './renderGrassWind';

/** Where tuft t of the n on a cell sits (angle and distance from the cell's middle), its turn and its size. */
export function renderGrassTuft_place(cell: number, t: number, n: number): { angle: number; distance: number; twist: number; scale: number } {
  const h = renderGrassTuft_hash(cell * 4 + t);
  return {
    angle: ((h & 1023) / 1023) * Math.PI * 2,
    distance: n === 1 ? 0.06 * ((h >> 10) & 3) : 0.1 + (((h >> 10) & 255) / 255) * 0.12,
    twist: (((h >> 18) & 255) / 255) * Math.PI * 2,
    scale: 0.75 + (((h >> 26) & 31) / 31) * 0.55,
  };
}

function renderGrassTuft_hash(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

/** [blade material, tip material] for a kind, both bent by the wind. */
export function renderGrassTuft_materials(kind: RenderGrassShapeKind): THREE.MeshStandardMaterial[] {
  const blade = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(kind.hue / 360, kind.sat / 100, kind.light / 100),
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.9,
  });
  const tipColor = new THREE.Color().setHSL(kind.tipHue / 360, kind.tipSat / 100, kind.tipLight / 100);
  const tip = new THREE.MeshStandardMaterial({
    color: tipColor, emissive: tipColor.clone().multiplyScalar(0.03), side: THREE.DoubleSide,
    roughness: 0.95 - (kind.tipShine / 100) * 0.7, metalness: 0,
  });
  for (const material of [blade, tip]) renderGrassWind_apply(material, renderGrassWind_sway(kind));
  return [blade, tip];
}
