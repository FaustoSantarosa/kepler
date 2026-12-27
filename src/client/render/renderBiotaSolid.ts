// @file The one solid complex biota is stacked from: a few rings between two points (tube, bead, cone, block or dome), two radii, a flatness and its wide direction; and the collector that keeps them by material group.
import * as THREE from 'three';

/** Material groups of a creature (at most renderMaterialGroups_MAX): color choices 0..3 of a genome, in order. */
export const renderBiotaSolid_GROUPS = ['skin', 'second', 'light', 'dark'] as const;

export interface RenderBiotaSolid {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Half widths at both ends. */
  r0: number;
  r1: number;
  /** 0 tube, 1 bead, 2 cone, 3 block, 4 dome (lifeBiota_FORMS). */
  form: number;
  /** Index in renderBiotaSolid_GROUPS. */
  color: number;
  /** Thickness against width (1 = round), and the direction its width lies in. */
  flat?: number;
  wide?: THREE.Vector3;
  /** Sides around it. */
  sides?: number;
  /** The bone it moves with (renderBiotaRig; none: the first). */
  bone?: number;
  /** What it is, for what may glow: the tip of a limb or sub-limb, the last link of one, the last link of a feeler, an eye (not its pupil), the nose. */
  part?: 'tip' | 'subTip' | 'end' | 'subEnd' | 'feeler' | 'eye' | 'nose';
  /** It glows (renderBiotaGlow), with a halo or without. */
  glow?: 'halo' | 'plain';
  /** Which limb it belongs to, sub-limbs and tips included (none: spines, sensors): for measuring overlap. */
  limb?: { set: number; spine: number; row: number; index: number };
}

/** Rings from start to end: [place along it 0..1, radius share, extra along it in radii (rounded ends)]. */
const RINGS: readonly (readonly [number, number, number])[][] = [
  [[0, 0, -0.55], [0, 0.72, -0.35], [0, 1, 0], [1, 1, 0], [1, 0.72, 0.35], [1, 0, 0.55]],
  [[-0.08, 0, 0], [0.03, 0.55, 0], [0.25, 0.9, 0], [0.5, 1, 0], [0.75, 0.9, 0], [0.97, 0.55, 0], [1.08, 0, 0]],
  [[0, 0, -0.25], [0, 0.8, -0.18], [0, 1, 0], [0.55, 0.5, 0], [1, 0, 0]],
  [[0, 0, -0.02], [0, 0.93, 0], [0.06, 1, 0], [0.94, 1, 0], [1, 0.93, 0], [1, 0, 0.02]],
  [[0.08, 0, 0], [0, 0.8, 0], [0.12, 1, 0], [0.5, 0.86, 0], [0.82, 0.5, 0], [1, 0, 0]],
];

/** Thin tubes (sub-limbs: there can be hundreds) get plain pointed ends. */
const THIN: readonly (readonly [number, number, number])[] = [[0, 0, -0.5], [0, 1, 0], [1, 1, 0], [1, 0, 0.5]];
const THIN_SIDES = 5;

export function renderBiotaSolid_build(solid: RenderBiotaSolid): THREE.BufferGeometry {
  const sides = solid.form === 3 ? 4 : solid.sides ?? 8;
  const rings = solid.form === 0 && sides <= THIN_SIDES ? THIN : RINGS[solid.form] ?? RINGS[0];
  const dir = solid.to.clone().sub(solid.from);
  const length = Math.max(1e-5, dir.length());
  dir.divideScalar(length);
  // Right-handed: x wide, y along, z thin.
  const x = (solid.wide ?? new THREE.Vector3(1, 0, 0)).clone();
  x.addScaledVector(dir, -x.dot(dir));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(dir, -dir.x);
  if (x.lengthSq() < 1e-6) x.set(0, 0, 1);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, dir);
  const flat = solid.flat ?? 1;
  const positions: number[] = [];
  const index: number[] = [];
  const starts: number[] = [];
  const at = new THREE.Vector3();
  for (const [t, share, extra] of rings) {
    // Cones and beads taper by their rings; r1 still narrows beads.
    const r = solid.form === 2 || solid.form === 4 ? solid.r0 : solid.r0 + (solid.r1 - solid.r0) * Math.min(1, Math.max(0, t));
    const along = t * length + extra * r * Math.min(1, flat * 1.5);
    starts.push(positions.length / 3);
    const count = share === 0 ? 1 : sides;
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / sides) * Math.PI * 2;
      // A block's corners reach out so its faces sit at the radius.
      const w = share * r * (solid.form === 3 ? Math.SQRT2 * 0.9 : 1);
      at.copy(solid.from).addScaledVector(dir, along).addScaledVector(x, Math.sin(a) * w).addScaledVector(z, Math.cos(a) * w * flat);
      positions.push(at.x, at.y, at.z);
    }
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    const [a, b] = [starts[k], starts[k + 1]];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (rings[k][1] === 0) index.push(a, b + j, b + i);
      else if (rings[k + 1][1] === 0) index.push(b, a + i, a + j);
      else index.push(a + i, a + j, b + j, a + i, b + j, b + i);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
