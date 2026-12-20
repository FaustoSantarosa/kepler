// @file Per-face colors: a mesh's triangles grouped into flat faces (a box side, a pentagon), each painted with a color group.
//
// A face is a set of touching triangles on one plane, numbered in the order their first triangle comes in the
// geometry: the same shape numbers always give the same face numbers (changing segments renumbers them).
import * as THREE from 'three';

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

/** The face number of every triangle (geometry order). */
export function renderModelPaint_faces(geometry: THREE.BufferGeometry): Int32Array {
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index ? index.count / 3 : pos.count / 3;
  const renderModelPaint_corner = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const renderModelPaint_key = (v: number) => `${Math.round(pos.getX(v) * 1e4)},${Math.round(pos.getY(v) * 1e4)},${Math.round(pos.getZ(v) * 1e4)}`;
  const normals: THREE.Vector3[] = [];
  const edges = new Map<string, number[]>();
  for (let t = 0; t < count; t++) {
    a.fromBufferAttribute(pos, renderModelPaint_corner(t, 0));
    b.fromBufferAttribute(pos, renderModelPaint_corner(t, 1));
    c.fromBufferAttribute(pos, renderModelPaint_corner(t, 2));
    normals.push(new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)).normalize());
    const keys = [renderModelPaint_key(renderModelPaint_corner(t, 0)), renderModelPaint_key(renderModelPaint_corner(t, 1)), renderModelPaint_key(renderModelPaint_corner(t, 2))];
    for (let k = 0; k < 3; k++) {
      const [p, q] = [keys[k], keys[(k + 1) % 3]];
      const edge = p < q ? `${p}|${q}` : `${q}|${p}`;
      const list = edges.get(edge);
      if (list) list.push(t);
      else edges.set(edge, [t]);
    }
  }
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const renderModelPaint_root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (const list of edges.values()) {
    for (let i = 1; i < list.length; i++) {
      const [s, t] = [list[0], list[i]];
      if (normals[s].dot(normals[t]) > 0.999) parent[Math.max(renderModelPaint_root(s), renderModelPaint_root(t))] = Math.min(renderModelPaint_root(s), renderModelPaint_root(t));
    }
  }
  const number = new Map<number, number>();
  return Int32Array.from({ length: count }, (_, t) => {
    const r = renderModelPaint_root(t);
    if (!number.has(r)) number.set(r, number.size);
    return number.get(r) as number;
  });
}

/**
 * Colors a mesh: `base` names the color group of each of the geometry's material groups (or of all of it), `faces`
 * repaints faces by number, then `triangles` single triangles by number (the geometry's own order). Triangles are
 * regrouped by color (one material per group); userData.faceOf and userData.triangleOf keep each drawn triangle's face
 * and own triangle number, userData.groupNames the groups' color names (the labs' hover text and picking).
 */
export function renderModelPaint_paint(mesh: THREE.Mesh, base: string[], faces: Record<string, string> | undefined, material: (name: string) => THREE.Material, triangles?: Record<string, string>): void {
  const geometry = mesh.geometry;
  if (!geometry.index) geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i));
  const index = geometry.index as THREE.BufferAttribute;
  const count = index.count / 3;
  const names: string[] = new Array<string>(count).fill(base[0]);
  for (const group of geometry.groups) {
    for (let t = group.start / 3; t < Math.min(count, (group.start + group.count) / 3); t++) names[t] = base[group.materialIndex ?? 0] ?? base[0];
  }
  const painted = faces && Object.keys(faces).length > 0;
  const single = triangles && Object.keys(triangles).length > 0;
  const used = [...new Set(names)];
  if (!painted && !single && used.length === 1) {
    geometry.clearGroups();
    mesh.material = material(used[0]);
    mesh.userData.groupNames = used;
    return;
  }
  const faceOf = renderModelPaint_faces(geometry);
  if (painted) for (let t = 0; t < count; t++) names[t] = faces[faceOf[t]] ?? names[t];
  if (single) for (let t = 0; t < count; t++) names[t] = triangles[t] ?? names[t];
  const colors = [...new Set(names)];
  const order = Array.from({ length: count }, (_, t) => t).sort((s, t) => colors.indexOf(names[s]) - colors.indexOf(names[t]) || s - t);
  const old = Array.from(index.array);
  const next: number[] = [];
  geometry.clearGroups();
  colors.forEach((color, materialIndex) => {
    const start = next.length;
    for (const t of order) if (names[t] === color) next.push(old[t * 3], old[t * 3 + 1], old[t * 3 + 2]);
    geometry.addGroup(start, next.length - start, materialIndex);
  });
  geometry.setIndex(next);
  mesh.userData.faceOf = Int32Array.from(order, (t) => faceOf[t]);
  mesh.userData.triangleOf = Int32Array.from(order);
  mesh.userData.groupNames = colors;
  mesh.material = colors.length === 1 ? material(colors[0]) : colors.map(material);
  if (colors.length === 1) geometry.clearGroups();
}
