// @file One grass tuft's geometry from a kind's numbers: curved tapered blades (group 0) and flat tip faces (group 1).
//
// Every vertex carries `along` (0 at the root … 1 at the tip) so the wind bends blades more toward the top, and the
// tips (along = 1) sway with their blade. Normals follow a soft dome over the tuft, so a tuft shades as one mass.
import * as THREE from 'three';

/** A grass kind as plain numbers (lengths in hundredths of a world unit, width in thousandths; see gameGrass). */
export interface RenderGrassShapeKind {
  shapeSeed: number;
  blades: number;
  height: number;
  width: number;
  /** Levels along a blade (2..6) and width profile: 0 pointed, 1 round, 2 leaf, 3 strap. */
  levels: number;
  profile: number;
  spread: number;
  lean: number;
  bend: number;
  stiffness: number;
  hue: number;
  sat: number;
  light: number;
  /** 0 none, 1 leaf, 2 star, 3 disc, 4 seed head. */
  tipShape: number;
  tipEvery: number;
  tipSize: number;
  tipHue: number;
  tipSat: number;
  tipLight: number;
  tipShine: number;
}

/** Builds the tuft (origin at its root, +Y up). Group 0 = blades, group 1 = tips (may be empty). */
export function renderGrassShape_build(kind: RenderGrassShapeKind): THREE.BufferGeometry {
  let seed = (kind.shapeSeed % 2147483646) + 1;
  const renderGrassShape_rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const along: number[] = [];
  const bladeIndex: number[] = [];
  const tipIndex: number[] = [];
  const spread = kind.spread / 100;
  const domeScale = 1.4 / (spread + 0.12);
  const renderGrassShape_vertex = (p: THREE.Vector3, t: number, shade: number, normal?: THREE.Vector3): number => {
    positions.push(p.x, p.y, p.z);
    const n = normal ?? new THREE.Vector3(p.x * domeScale, 1, p.z * domeScale).normalize();
    normals.push(n.x, n.y, n.z);
    colors.push(shade, shade, shade);
    along.push(t);
    return positions.length / 3 - 1;
  };
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < kind.blades; i++) {
    const angle = (i / kind.blades) * Math.PI * 2 + renderGrassShape_rand() * 0.9;
    const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const base = out.clone().multiplyScalar(spread * (0.25 + 0.75 * renderGrassShape_rand()));
    const h = (kind.height / 100) * (0.65 + 0.5 * renderGrassShape_rand());
    const lean = (kind.lean / 100) * h * (0.6 + 0.8 * renderGrassShape_rand());
    const curl = (kind.bend / 100) * (0.7 + 0.6 * renderGrassShape_rand());
    const width = (kind.width / 1000) * (0.8 + 0.4 * renderGrassShape_rand());
    const levels = Math.max(2, Math.min(8, kind.levels));
    // Centerline: rises and leans outward; curl pushes the top further out and lower (a drooping leaf).
    const renderGrassShape_point = (t: number) =>
      base.clone()
        .addScaledVector(out, lean * t + curl * h * 0.75 * t * t)
        .addScaledVector(up, h * t * (1 - 0.4 * curl * t * t));
    let prev: [number, number] | null = null;
    for (let s = 0; s < levels; s++) {
      // Round ends need levels packed toward the tip, or the curve shows as one big triangle.
      const u = s / levels;
      const t = kind.profile === 1 || kind.profile === 3 ? 1 - Math.pow(1 - u, 1.5) : u;
      const w = width * renderGrassShape_width(kind.profile, t);
      const c = renderGrassShape_point(t);
      const shade = 0.5 + 0.6 * t;
      const pair: [number, number] = [renderGrassShape_vertex(c.clone().addScaledVector(side, -w), t, shade), renderGrassShape_vertex(c.clone().addScaledVector(side, w), t, shade)];
      if (prev) bladeIndex.push(prev[0], prev[1], pair[1], prev[0], pair[1], pair[0]);
      prev = pair;
    }
    const top = renderGrassShape_point(1);
    const tipVertex = renderGrassShape_vertex(top, 1, 1.1);
    if (prev) bladeIndex.push(prev[0], prev[1], tipVertex);
    if (kind.tipShape > 0 && renderGrassShape_rand() * 100 < kind.tipEvery) {
      const tangent = top.clone().sub(renderGrassShape_point(0.9)).normalize();
      renderGrassShape_tip(kind, top, tangent, side, (kind.tipSize / 100) * (0.75 + 0.5 * renderGrassShape_rand()), renderGrassShape_vertex, tipIndex);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  geometry.setIndex([...bladeIndex, ...tipIndex]);
  geometry.addGroup(0, bladeIndex.length, 0);
  geometry.addGroup(bladeIndex.length, tipIndex.length, 1);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Blade width (0..1 of the widest) at t along it (0 root … 1 tip, where it closes to a point). */
function renderGrassShape_width(profile: number, t: number): number {
  if (profile === 1) return Math.sqrt(Math.max(0, 1 - t * t)); // round: a quarter ellipse each side = a half-disc end
  if (profile === 2) return Math.sin(Math.PI * (0.12 + 0.88 * t)); // leaf: narrow root, widest near the middle
  if (profile === 3) return t < 0.75 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.75) / 0.25) ** 2)); // strap: even, short round end
  return Math.pow(1 - t, 0.7); // pointed
}

/** A flat face at a blade's end: across the blade's direction (leaf, star, disc) or along it (seed head). */
function renderGrassShape_tip(
  kind: RenderGrassShapeKind, top: THREE.Vector3, tangent: THREE.Vector3, side: THREE.Vector3, size: number,
  renderGrassShape_vertex: (p: THREE.Vector3, t: number, shade: number, normal?: THREE.Vector3) => number, index: number[],
): void {
  const seedHead = kind.tipShape === 4;
  // Plane axes: a = first in-plane axis, b = second. Normals come from the tuft's dome (no normal given), like the blades.
  const a = side.clone().normalize();
  const b = seedHead ? tangent.clone() : new THREE.Vector3().crossVectors(tangent, a).normalize();
  const center = top.clone().addScaledVector(tangent, seedHead ? size * 0.9 : size * 0.05);
  const outline: [number, number][] = [];
  if (kind.tipShape === 1) outline.push([1.3, 0], [0, 0.5], [-1.3, 0], [0, -0.5]); // leaf: a diamond across the blade
  else if (kind.tipShape === 2) for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? 1.3 : 0.5;
    outline.push([Math.cos((k / 10) * Math.PI * 2) * r, Math.sin((k / 10) * Math.PI * 2) * r]);
  }
  else if (kind.tipShape === 3) for (let k = 0; k < 8; k++) outline.push([Math.cos((k / 8) * Math.PI * 2), Math.sin((k / 8) * Math.PI * 2)]);
  else for (let k = 0; k < 8; k++) outline.push([Math.cos((k / 8) * Math.PI * 2) * 0.45, Math.sin((k / 8) * Math.PI * 2) * 1.2]);
  const middle = renderGrassShape_vertex(center, 1, 1.1);
  const ring = outline.map(([x, y]) => renderGrassShape_vertex(center.clone().addScaledVector(a, x * size).addScaledVector(b, y * size), 1, 1));
  for (let k = 0; k < ring.length; k++) index.push(middle, ring[k], ring[(k + 1) % ring.length]);
}
