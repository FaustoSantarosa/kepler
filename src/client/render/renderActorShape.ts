// @file Geometry helpers for the astronaut's body: the flat-bottomed capsule (legs, boots) and the cut of a shape by a plane.
import * as THREE from 'three';

/**
 * Keeps the part of a geometry on the plane's positive side (normals kept, cut triangles clipped) and closes the
 * opening with a flat cap on the plane. Meant for convex shapes (the cut is then one convex polygon).
 */
export function renderActorShape_clip(source: THREE.BufferGeometry, plane: THREE.Plane): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const outPos: number[] = [];
  const outNor: number[] = [];
  const rim: THREE.Vector3[] = [];
  type Corner = { p: THREE.Vector3; n: THREE.Vector3; d: number };
  for (let t = 0; t < pos.count; t += 3) {
    const tri: Corner[] = [0, 1, 2].map((k) => {
      const p = new THREE.Vector3().fromBufferAttribute(pos, t + k);
      return { p, n: new THREE.Vector3().fromBufferAttribute(nor, t + k), d: plane.distanceToPoint(p) };
    });
    // Sutherland–Hodgman against one plane.
    const kept: Corner[] = [];
    tri.forEach((a, k) => {
      const b = tri[(k + 1) % 3];
      if (a.d >= 0) kept.push(a);
      if ((a.d >= 0) !== (b.d >= 0)) {
        const f = a.d / (a.d - b.d);
        const p = a.p.clone().lerp(b.p, f);
        kept.push({ p, n: a.n.clone().lerp(b.n, f).normalize(), d: 0 });
        rim.push(p);
      }
    });
    for (let k = 1; k + 1 < kept.length; k++) {
      for (const c of [kept[0], kept[k], kept[k + 1]]) {
        outPos.push(c.p.x, c.p.y, c.p.z);
        outNor.push(c.n.x, c.n.y, c.n.z);
      }
    }
  }
  if (rim.length >= 3) {
    // The cap: a fan around the rim's centre, its points sorted by angle on the plane, facing out of the kept part.
    const centre = rim.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(rim.length);
    const out = plane.normal.clone().negate();
    const u = new THREE.Vector3().subVectors(rim[0], centre).normalize();
    const v = new THREE.Vector3().crossVectors(out, u);
    const ring = rim
      .map((p) => ({ p, a: Math.atan2(p.clone().sub(centre).dot(v), p.clone().sub(centre).dot(u)) }))
      .sort((x, y) => x.a - y.a)
      .filter((x, i, all) => i === 0 || x.p.distanceTo(all[i - 1].p) > 1e-6)
      .map((x) => x.p);
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k];
      const b = ring[(k + 1) % ring.length];
      // Sorted counter-clockwise around out: centre, a, b faces out.
      for (const p of [centre, a, b]) {
        outPos.push(p.x, p.y, p.z);
        outNor.push(out.x, out.y, out.z);
      }
    }
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(outNor, 3));
  return result;
}

/**
 * One geometry in two colors: the part on the plane's positive side is group 0, the other side group 1 (each closed
 * on the plane; the two caps meet inside). For a two-material mesh.
 */
export function renderActorShape_split(source: THREE.BufferGeometry, plane: THREE.Plane): THREE.BufferGeometry {
  return renderActorShape_pieces(source, [[plane], [plane.clone().negate()]]);
}

/** One geometry in several colors: piece i (what lies on the positive side of all its planes) is group i. */
export function renderActorShape_pieces(source: THREE.BufferGeometry, pieces: THREE.Plane[][]): THREE.BufferGeometry {
  const parts = pieces.map((planes) => planes.reduce((g, plane) => renderActorShape_clip(g, plane), source));
  const positions: number[] = [];
  const normals: number[] = [];
  const result = new THREE.BufferGeometry();
  parts.forEach((part, i) => {
    const start = positions.length / 3;
    positions.push(...(part.getAttribute('position').array as Float32Array));
    normals.push(...(part.getAttribute('normal').array as Float32Array));
    result.addGroup(start, positions.length / 3 - start, i);
  });
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return result;
}

/** A capsule with a flat bottom at y 0 (a lathe), rounded on top. */
export function renderActorShape_flatCapsule(radius: number, height: number): THREE.BufferGeometry {
  const points = [new THREE.Vector2(0, 0), new THREE.Vector2(radius, 0)];
  const straight = Math.max(0, height - radius);
  points.push(new THREE.Vector2(radius, straight));
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * radius, straight + Math.sin(a) * radius));
  }
  return new THREE.LatheGeometry(points, 8);
}

/**
 * A hexagonal prism along z (front face at +depth/2): flat top and bottom edges `halfTop` from the middle, at
 * ±halfHeight, and a point on each side `point` beyond them (point = halfTop gives a regular hexagon when halfHeight =
 * halfTop × √3). Flat-shaded; group 0 the sides and back, group 1 the front.
 */
export function renderActorShape_hexPrism(halfTop: number, halfHeight: number, point: number, depth: number): THREE.BufferGeometry {
  const ring: [number, number][] = [[halfTop + point, 0], [halfTop, halfHeight], [-halfTop, halfHeight], [-halfTop - point, 0], [-halfTop, -halfHeight], [halfTop, -halfHeight]];
  const [front, back] = [depth / 2, -depth / 2];
  const rest: number[] = [];
  const face: number[] = [];
  for (let i = 1; i < 5; i++) {
    face.push(...ring[0], front, ...ring[i], front, ...ring[i + 1], front);
    rest.push(...ring[0], back, ...ring[i + 1], back, ...ring[i], back);
  }
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 6];
    rest.push(a[0], a[1], back, b[0], b[1], back, b[0], b[1], front, a[0], a[1], back, b[0], b[1], front, a[0], a[1], front);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...rest, ...face], 3));
  geometry.computeVertexNormals();
  geometry.addGroup(0, rest.length / 3, 0);
  geometry.addGroup(rest.length / 3, face.length / 3, 1);
  return geometry;
}
