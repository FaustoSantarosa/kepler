// @file The parametric rock (intelligence 0-inerte life, notes/LIFE.md §15): numbers → one rock geometry. Convex hulls of a point set, bent, cut and lumped.
//
// A rock is the convex hull of a point set: random points on a sphere (`base` 0, `points` of them) or the corners of
// a Platonic solid (1 tetrahedron, 2 cube, 3 octahedron, 4 dodecahedron, 5 icosahedron). Then, in this order: each
// point is pushed by `jitter`; the set is stretched per axis, tapered and twisted along its height, leaned (sheared)
// sideways, chipped by flat cuts, flattened at its bottom and top. `lumps` > 1 adds smaller hulls around the first
// (their union is not convex: clusters, knobbly rocks, split stones). The origin is at the feet: the lowest point
// sits `sink` % of the height below y = 0. Base 4 with no jitter, stretch 100 and no cuts is the plain dodecahedron
// of the game's first rock. Floats are fine here (client/render only); the numbers themselves are game-friendly
// integers except `size` (units) and `sink`.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** One rock's numbers (also the keys of a `rock` shape in renderModels.config.json and of gameRock.config.json's archetypes). */
export interface RenderRockShapeValues {
  /** Radius before stretching, in units. */
  size: number;
  /** 0 random points on a sphere, 1 tetrahedron, 2 cube, 3 octahedron, 4 dodecahedron, 5 icosahedron. */
  base: number;
  /** How many random points (base 0): few = angular, many = round. */
  points: number;
  /** Each point moved by up to this % of the radius (toward or away from the middle, and sideways). */
  jitter: number;
  /** % per axis (100 = as is): long, tall, flat rocks. */
  stretchX: number;
  stretchY: number;
  stretchZ: number;
  /** % the width shrinks from the bottom to the top (negative: wider at the top). */
  taper: number;
  /** Degrees the top turns against the bottom. */
  twist: number;
  /** How far the top leans sideways, % of the height. */
  lean: number;
  /** Flat cuts at random places, each cutting this % of the radius deep. */
  chips: number;
  chipDepth: number;
  /** % of the half height cut flat at the bottom / top (100 = cut at the middle). */
  flatBottom: number;
  flatTop: number;
  /** Hulls in all (1 = one convex rock); the others are `lumpSize` % as big, `lumpSpread` % of the radius out. */
  lumps: number;
  lumpSize: number;
  lumpSpread: number;
  /** % of the height under the ground (origin at the feet). */
  sink: number;
  seed: number;
}

/** The game's first rock (a dodecahedron of radius 0.17): the defaults of a `rock` shape. */
export const renderRockShape_DEFAULTS: RenderRockShapeValues = {
  size: 0.17, base: 4, points: 20, jitter: 0, stretchX: 100, stretchY: 100, stretchZ: 100, taper: 0, twist: 0, lean: 0,
  chips: 0, chipDepth: 20, flatBottom: 0, flatTop: 0, lumps: 1, lumpSize: 60, lumpSpread: 70, sink: 12.219, seed: 1,
};

/** The base solids' corners (unit radius), as three.js builds them: base 4 is exactly the old dodecahedron. */
const SOLIDS: (() => THREE.BufferGeometry)[] = [
  () => new THREE.BufferGeometry(),
  () => new THREE.TetrahedronGeometry(1, 0),
  () => new THREE.BoxGeometry(2 / Math.sqrt(3), 2 / Math.sqrt(3), 2 / Math.sqrt(3)),
  () => new THREE.OctahedronGeometry(1, 0),
  () => new THREE.DodecahedronGeometry(1, 0),
  () => new THREE.IcosahedronGeometry(1, 0),
];

/** A small seeded random source (0..1). */
function renderRockShape_random(seed: number): () => number {
  let s = (Math.round(seed) >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The unit corners of the base: a solid's unique vertices, or random points spread evenly over a sphere. */
function renderRockShape_base(v: RenderRockShapeValues, random: () => number): THREE.Vector3[] {
  const base = Math.round(v.base);
  if (base >= 1 && base < SOLIDS.length) {
    const position = SOLIDS[base]().getAttribute('position');
    const seen = new Map<string, THREE.Vector3>();
    for (let i = 0; i < position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      seen.set(`${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`, p);
    }
    return [...seen.values()];
  }
  // A golden-angle spiral, turned and nudged at random: even, but not regular.
  const count = Math.max(4, Math.round(v.points));
  const turn = random() * Math.PI * 2;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const a = turn + i * Math.PI * (3 - Math.sqrt(5)) + (random() - 0.5) * 0.6;
    points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return points;
}

/** One hull's points, in units, before sinking (centered on the origin). */
function renderRockShape_hull(v: RenderRockShapeValues, random: () => number, scale: number): THREE.Vector3[] {
  const radius = v.size * scale;
  const jitter = v.jitter / 100;
  const points = renderRockShape_base(v, random).map((p) => {
    const q = p.clone().multiplyScalar(1 + (random() * 2 - 1) * jitter);
    q.add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(jitter));
    return q.multiplyScalar(radius);
  });
  for (const p of points) p.set((p.x * v.stretchX) / 100, (p.y * v.stretchY) / 100, (p.z * v.stretchZ) / 100);
  const box = new THREE.Box3().setFromPoints(points);
  const height = Math.max(1e-6, box.max.y - box.min.y);
  for (const p of points) {
    const up = (p.y - box.min.y) / height; // 0 at the bottom, 1 at the top
    const wide = Math.max(0.05, 1 - (v.taper / 100) * up);
    p.x *= wide;
    p.z *= wide;
    const a = THREE.MathUtils.degToRad(v.twist) * (up - 0.5);
    const [x, z] = [p.x, p.z];
    p.x = x * Math.cos(a) - z * Math.sin(a);
    p.z = x * Math.sin(a) + z * Math.cos(a);
    p.x += (v.lean / 100) * height * up;
  }
  // Chips: a plane at a random direction (never straight down: the bottom has its own cut), points beyond it pressed onto it.
  for (let c = 0; c < Math.round(v.chips); c++) {
    const n = new THREE.Vector3(random() * 2 - 1, random() * 1.6 - 0.6, random() * 2 - 1).normalize();
    const reach = Math.max(...points.map((p) => p.dot(n)));
    const cut = reach - (radius * v.chipDepth) / 100;
    for (const p of points) {
      const d = p.dot(n) - cut;
      if (d > 0) p.addScaledVector(n, -d);
    }
  }
  const flat = new THREE.Box3().setFromPoints(points);
  const half = (flat.max.y - flat.min.y) / 2;
  const floor = flat.min.y + (half * v.flatBottom) / 100;
  const roof = flat.max.y - (half * v.flatTop) / 100;
  for (const p of points) p.y = Math.min(Math.max(p.y, floor), Math.max(floor + 1e-4, roof));
  return points;
}

/** The rock's geometry (not smoothed: renderModel_geometry welds and smooths every shape). Origin at its feet. */
export function renderRockShape_geometry(values: Partial<RenderRockShapeValues>): THREE.BufferGeometry {
  const v = { ...renderRockShape_DEFAULTS, ...values };
  const random = renderRockShape_random(v.seed);
  const hulls = [renderRockShape_hull(v, random, 1)];
  const lumps = Math.max(1, Math.round(v.lumps));
  const turn = random() * Math.PI * 2;
  for (let i = 1; i < lumps; i++) {
    const hull = renderRockShape_hull(v, random, (v.lumpSize / 100) * (0.8 + random() * 0.4));
    const a = turn + ((i - 1) / (lumps - 1)) * Math.PI * 2 + (random() - 0.5);
    const out = (v.size * v.lumpSpread) / 100;
    const low = new THREE.Box3().setFromPoints(hulls[0]).min.y - new THREE.Box3().setFromPoints(hull).min.y; // lumps stand on the same ground
    const offset = new THREE.Vector3((Math.cos(a) * out * v.stretchX) / 100, low, (Math.sin(a) * out * v.stretchZ) / 100);
    hulls.push(hull.map((p) => p.add(offset)));
  }
  const all = new THREE.Box3();
  for (const hull of hulls) for (const p of hull) all.expandByPoint(p);
  const lift = -all.min.y - ((all.max.y - all.min.y) * v.sink) / 100;
  const geometries = hulls.map((hull) => new ConvexGeometry(hull.map((p) => p.setY(p.y + lift))));
  const geometry = geometries.length === 1 ? geometries[0] : (mergeGeometries(geometries) ?? geometries[0]);
  geometry.userData.shape = { type: 'rock', ...v };
  return geometry;
}
