// @file One rock kind of a CB as a mesh (decision 0036); which thing is drawn as which kind: renderKinds.
//
// The kinds come from the game (gameRock: shape numbers, height, color, all integers). A kind's mesh is the rock shape
// (renderRockShape through renderModel_geometry: soft look) scaled so its height over the ground is the kind's
// height, and smaller if that makes it wider than its role allows.
import * as THREE from 'three';
import { renderGlow_build } from './renderGlow';
import { renderModel_geometry, renderModel_material } from './renderModel';

/** One rock kind, as the game gives it (lengths in hundredths of a unit). */
export interface RenderRocksKind {
  role: string;
  material: string;
  archetype: string;
  shape: Record<string, number>;
  height: number;
  maxWidth: number;
  hue: number;
  sat: number;
  light: number;
  /** How strongly it shines in its own color, % (0 or none: matte). */
  glow?: number;
}

/** A glowing rock's halo: its radius before the halo's spread, times the rock's longest side. */
const HALO = 0.6;

/** Origin at its feet. */
export function renderRocks_build(kind: RenderRocksKind): THREE.Group {
  const group = new THREE.Group();
  const shape: Record<string, number | string> = { ...kind.shape, size: kind.shape.size / 100, type: 'rock' };
  const geometry = renderModel_geometry(shape as { type: string });
  geometry.computeBoundingBox();
  const box = geometry.boundingBox as THREE.Box3;
  const tall = Math.max(1e-4, box.max.y);
  const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 1e-4);
  const scale = Math.min(kind.height / 100 / tall, kind.maxWidth / 100 / wide);
  geometry.scale(scale, scale, scale);
  const color = new THREE.Color().setHSL(kind.hue / 360, kind.sat / 100, kind.light / 100);
  const shine = (kind.glow ?? 0) / 100;
  const mesh = new THREE.Mesh(geometry, renderModel_material(color.getHex(), shine > 0 ? { emissive: color.clone().multiplyScalar(shine).getHex() } : {}));
  mesh.name = `${kind.material} ${kind.role} (${kind.archetype})`;
  group.add(mesh);
  if (shine > 0) {
    // Its halo stands round its middle, as wide as the rock: seen past its outline.
    const [high, across] = [tall * scale, wide * scale];
    group.add(renderGlow_build([{ at: new THREE.Vector3(0, high / 2, 0), radius: Math.max(high, across) * HALO, color }]));
  }
  return group;
}
