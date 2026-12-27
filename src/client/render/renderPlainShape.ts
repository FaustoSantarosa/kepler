// @file A shape drawn with far fewer triangles (toaster quality): the same corners, a shorter list of triangles between some of them, so its place, size, color, motions and what can be done with it stay.
//
// Each solid of a shape (its triangles that touch) is cut into a few boxes, as stretched as the solid is, and the
// corners in a box become one. A solid that would lose too much of its surface (a thin or slanted one) is cut finer,
// and at last left whole: nothing ever disappears. Only the index changes, so going back is exact.
import * as THREE from 'three';

/** Boxes per side of a solid: small ones, those with this share of the shape's surface, and the finest tried. */
const CUTS = { small: 2, big: 3, most: 4 };
const BIG = 0.25;
/** Share of a solid's surface that must be left. */
const KEEP = 0.55;
/** Shapes with fewer triangles are left as they are. */
const FEW = 24;

interface RenderPlainShapeList {
  index: THREE.BufferAttribute | null;
  groups: THREE.BufferGeometry['groups'];
}

/** Both lists of a shape, once it was drawn plain. */
const made = new WeakMap<THREE.BufferGeometry, { full: RenderPlainShapeList; plain: RenderPlainShapeList }>();

/** Draws a shape plain or, as built, in full. */
export function renderPlainShape_use(geometry: THREE.BufferGeometry, plain: boolean): void {
  let lists = made.get(geometry);
  if (!lists) {
    if (!plain || geometry.hasAttribute('corner')) return; // halos (renderGlow) are flat squares
    const full = { index: geometry.index, groups: geometry.groups };
    made.set(geometry, (lists = { full, plain: renderPlainShape_make(geometry) ?? full }));
  }
  const { index, groups } = plain ? lists.plain : lists.full;
  geometry.setIndex(index);
  geometry.groups = groups;
}

/** The shorter list; null = nothing to gain. */
function renderPlainShape_make(geometry: THREE.BufferGeometry): RenderPlainShapeList | null {
  const position = geometry.getAttribute('position');
  const count = geometry.index ? geometry.index.count : position.count;
  if (count < FEW * 3) return null;
  const corners = Array.from({ length: count }, (_, i) => (geometry.index ? geometry.index.getX(i) : i));
  const solids = renderPlainShape_solids(geometry, corners);
  const at = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  const surface = [...solids.values()].map((list) => renderPlainShape_surface(list.map((t) => [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]]), at));
  const whole = surface.reduce((sum, one) => sum + one, 0);
  const left = new Map<number, number[]>(); // by the old triangle's number, so each stays in its group
  [...solids.values()].forEach((list, i) => {
    const triangles = list.map((t) => [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]]);
    const plain = renderPlainShape_solid(triangles, at, surface[i], surface[i] > whole * BIG ? CUTS.big : CUTS.small);
    plain.forEach((triangle, k) => triangle && left.set(list[k], triangle));
  });
  const order = [...left.keys()].sort((a, b) => a - b);
  const groups = geometry.groups.map((group) => {
    const inside = order.filter((t) => t * 3 >= group.start && t * 3 < group.start + group.count);
    return { start: order.indexOf(inside[0]) * 3, count: inside.length * 3, materialIndex: group.materialIndex };
  }).filter((group) => group.count > 0);
  return { index: new THREE.Uint32BufferAttribute(order.flatMap((t) => left.get(t)!), 1), groups };
}

/** The triangles (by number) of each solid: those that share a corner's place, and the bone that moves it. */
function renderPlainShape_solids(geometry: THREE.BufferGeometry, corners: readonly number[]): Map<number, number[]> {
  const position = geometry.getAttribute('position');
  const bone = geometry.getAttribute('biotaBone') as THREE.BufferAttribute | undefined;
  const places = new Map<string, number>();
  const of = Array.from({ length: position.count }, (_, i) => {
    const key = `${Math.round(position.getX(i) * 1e4)},${Math.round(position.getY(i) * 1e4)},${Math.round(position.getZ(i) * 1e4)},${bone?.getX(i) ?? 0}`;
    if (!places.has(key)) places.set(key, i);
    return places.get(key)!;
  });
  const parent = of.map((_, i) => i);
  const renderPlainShape_root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < corners.length; i += 3) for (const k of [1, 2]) parent[renderPlainShape_root(of[corners[i + k]])] = renderPlainShape_root(of[corners[i]]);
  const solids = new Map<number, number[]>();
  for (let t = 0; t < corners.length / 3; t++) {
    const root = renderPlainShape_root(of[corners[t * 3]]);
    solids.set(root, [...(solids.get(root) ?? []), t]);
  }
  return solids;
}

/** Per triangle of one solid, what is left of it (null: nothing). */
function renderPlainShape_solid(triangles: number[][], at: readonly THREE.Vector3[], surface: number, cuts: number): (number[] | null)[] {
  const used = [...new Set(triangles.flat())];
  const box = new THREE.Box3().setFromPoints(used.map((i) => at[i]));
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  for (let n = cuts; n <= CUTS.most; n++) {
    const renderPlainShape_cut = (value: number, from: number, span: number): number => (span > 1e-6 ? Math.min(n - 1, Math.floor(((value - from) / span) * n)) : 0);
    // Each box keeps its corner farthest out: the solid stays as big as it was.
    const best = new Map<number, number>();
    const cell = new Map<number, number>();
    for (const i of used) {
      const p = at[i];
      const key = (renderPlainShape_cut(p.x, box.min.x, size.x) * n + renderPlainShape_cut(p.y, box.min.y, size.y)) * n + renderPlainShape_cut(p.z, box.min.z, size.z);
      cell.set(i, key);
      const now = best.get(key);
      if (now === undefined || p.distanceToSquared(middle) > at[now].distanceToSquared(middle)) best.set(key, i);
    }
    const seen = new Set<string>();
    const plain = triangles.map((triangle) => {
      const next = triangle.map((i) => best.get(cell.get(i)!)!);
      const key = [...next].sort((a, b) => a - b).join();
      if (new Set(next).size < 3 || seen.has(key)) return null;
      seen.add(key);
      return next;
    });
    const left = plain.filter((triangle) => triangle !== null);
    if (left.length < triangles.length && renderPlainShape_surface(left, at) >= surface * KEEP) return plain;
  }
  return triangles;
}

const [ab, ac] = [new THREE.Vector3(), new THREE.Vector3()];

function renderPlainShape_surface(triangles: readonly number[][], at: readonly THREE.Vector3[]): number {
  return triangles.reduce((sum, [a, b, c]) => sum + ab.subVectors(at[b], at[a]).cross(ac.subVectors(at[c], at[a])).length() / 2, 0);
}
