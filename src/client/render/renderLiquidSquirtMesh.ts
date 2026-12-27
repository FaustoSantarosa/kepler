// @file The squirt's meshes: one dynamic mesh of rings for the jet and its drops, one drape for the puddle, each drawn twice (the liquid, and the halo of glowing foam).
import * as THREE from 'three';
import type { RenderLiquidSquirtBead } from './renderLiquidSquirt';

export interface RenderLiquidSquirtMesh {
  jet: THREE.BufferGeometry;
  film: THREE.BufferGeometry;
}

/** Vertices around the jet; most rings (beads, caps and drops). */
const SIDES = 12;
const RINGS = 420;
/** The puddle: spokes, and its rings from the middle (0) past its edge (1), where only its halo shows. */
const SPOKES = 28;
const FILM = [0, 0.35, 0.65, 0.85, 1, 1.25];
/** A drop, or a jet's end, from its point to its full width: [place along, half width, how much it faces along]. */
const CAP: [number, number, number][] = [[1, 0, 1], [0.75, 0.66, 0.75]];
/** A lump thinner than this share of the jet has parted. */
const PARTED = 0.3;
const UP = new THREE.Vector3(0, 1, 0);

export function renderLiquidSquirtMesh_create(group: THREE.Group, material: THREE.Material, halo: THREE.Material): RenderLiquidSquirtMesh {
  const jet = renderLiquidSquirtMesh_buffer(RINGS, SIDES, 1);
  const film = renderLiquidSquirtMesh_buffer(FILM.length, SPOKES, 0);
  for (const [name, geometry] of [['jet', jet], ['puddle', film]] as const) {
    for (const look of [material, halo]) {
      const mesh = new THREE.Mesh(geometry, look);
      mesh.name = look === halo ? `${name} halo` : name;
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.renderOrder = look === halo ? 2 : 1;
      mesh.userData.noBounds = true;
      group.add(mesh);
    }
  }
  group.visible = false;
  return { jet, film };
}

/** Rings of `sides` vertices, each joined to the next. */
function renderLiquidSquirtMesh_buffer(rings: number, sides: number, round: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const count = rings * sides;
  for (const [name, size] of [['position', 3], ['normal', 3], ['aAxis', 3], ['aLocal', 2], ['aDepth', 1], ['aRound', 1]] as const) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size).fill(name === 'aRound' ? round : 0), size).setUsage(name === 'aRound' ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage));
  }
  const index: number[] = [];
  for (let r = 0; r + 1 < rings; r++) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [r * sides + i, r * sides + ((i + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  return geometry;
}

function renderLiquidSquirtMesh_send(geometry: THREE.BufferGeometry): void {
  for (const name of ['position', 'normal', 'aAxis', 'aLocal', 'aDepth']) geometry.getAttribute(name).needsUpdate = true;
}

export function renderLiquidSquirtMesh_draw(mesh: RenderLiquidSquirtMesh, beads: RenderLiquidSquirtBead[], drops: RenderLiquidSquirtBead[], shape: { breakSeconds: number; pinch: number; lump: number; gap: number }): void {
  const g = mesh.jet;
  const [position, normal, axis, local, depth] = ['position', 'normal', 'aAxis', 'aLocal', 'aDepth'].map((name) => g.getAttribute(name) as THREE.BufferAttribute);
  const [side, over, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let ring = 0;
  /** `lean`: how much the ring faces along `way` (a cap). */
  const renderLiquidSquirtMesh_ring = (at: THREE.Vector3, way: THREE.Vector3, r: number, body: number, along: number, lean: number): void => {
    if (ring >= RINGS) return;
    side.crossVectors(Math.abs(way.y) > 0.98 ? n.set(1, 0, 0) : UP, way).normalize();
    over.crossVectors(way, side);
    const flat = Math.sqrt(1 - lean * lean);
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const k = ring * SIDES + i;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
      position.setXYZ(k, at.x + n.x * r, at.y + n.y * r, at.z + n.z * r);
      n.multiplyScalar(flat).addScaledVector(way, lean);
      normal.setXYZ(k, n.x, n.y, n.z);
      axis.setXYZ(k, way.x, way.y, way.z);
      // Mirrored left and right: no seam.
      local.setXY(k, Math.abs(a - Math.PI) * body, along);
      depth.setX(k, body);
    }
    ring++;
  };
  const spot = new THREE.Vector3();
  const renderLiquidSquirtMesh_cap = (at: THREE.Vector3, way: THREE.Vector3, r: number, along: number, end: 1 | -1): void => {
    for (const [far, wide, lean] of end > 0 ? [...CAP].reverse() : CAP) renderLiquidSquirtMesh_ring(spot.copy(at).addScaledVector(way, far * r * end), way, wide * r, r, along + far * r * end, lean * end);
  };
  // The jet's runs, from the last bead thrown (nearest the nozzle) outward: rings must go the way `way` points.
  const way = new THREE.Vector3();
  let open: { at: THREE.Vector3; way: THREE.Vector3; r: number; along: number } | null = null;
  for (let i = beads.length - 1; i >= 0; i--) {
    const bead = beads[i];
    const [ahead, behind] = [bead.joined ? beads[i - 1] : undefined, beads[i + 1]?.joined ? beads[i + 1] : undefined];
    const loose = Math.min(1, bead.age / Math.max(0.01, shape.breakSeconds));
    const pinched = 1 - shape.pinch * loose * (0.5 + 0.5 * Math.sin((bead.along / (bead.r * shape.lump)) * Math.PI * 2));
    const parted = pinched < PARTED && beads.length > 1;
    if (!parted) {
      way.copy(bead.velocity).normalize();
      if (ahead && behind) way.copy(ahead.at).sub(behind.at).normalize();
      if (way.lengthSq() < 0.5) way.copy(UP);
      // The faster it falls the farther two beads are apart, and the thinner the jet.
      const r = bead.r * Math.sqrt(pinched);
      if (!open) renderLiquidSquirtMesh_cap(bead.at, way, r, bead.along, -1);
      renderLiquidSquirtMesh_ring(bead.at, way, r, r, bead.along, 0);
      open = { at: bead.at, way: way.clone(), r, along: bead.along };
    }
    if (open && (parted || !ahead || i === 0)) {
      renderLiquidSquirtMesh_cap(open.at, open.way, open.r, open.along, 1);
      open = null;
    }
  }
  for (const drop of drops) {
    way.copy(drop.velocity).normalize();
    renderLiquidSquirtMesh_cap(drop.at, way, drop.r, drop.along, -1);
    renderLiquidSquirtMesh_ring(drop.at, way, drop.r, drop.r, drop.along, 0);
    renderLiquidSquirtMesh_cap(drop.at, way, drop.r, drop.along, 1);
  }
  g.setDrawRange(0, Math.max(0, ring - 1) * SIDES * 6);
  renderLiquidSquirtMesh_send(g);
}

/** A thin film over the floor round `at`: deepest in the middle, a wobbly edge. */
export function renderLiquidSquirtMesh_puddle(mesh: RenderLiquidSquirtMesh, at: THREE.Vector3, radius: number, deep: number, floor: (x: number, z: number) => number): void {
  const g = mesh.film;
  if (radius <= 0) return void g.setDrawRange(0, 0);
  const [position, normal, axis, local, depth] = ['position', 'normal', 'aAxis', 'aLocal', 'aDepth'].map((name) => g.getAttribute(name) as THREE.BufferAttribute);
  FILM.forEach((out, r) => {
    for (let i = 0; i < SPOKES; i++) {
      // This way round it faces up.
      const a = (i / SPOKES) * Math.PI * 2;
      const reach = radius * out * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5));
      const [x, z] = [at.x + Math.cos(a) * reach, at.z + Math.sin(a) * reach];
      const k = r * SPOKES + i;
      const film = deep * 0.9 * (1 - out * out);
      position.setXYZ(k, x, floor(x, z) + deep * 0.12 + Math.max(0, film) * 0.5, z);
      normal.setXYZ(k, 0, 1, 0);
      axis.setXYZ(k, 0, 0, 1);
      local.setXY(k, x, z);
      depth.setX(k, film);
    }
  });
  g.setDrawRange(0, (FILM.length - 1) * SPOKES * 6);
  renderLiquidSquirtMesh_send(g);
}
