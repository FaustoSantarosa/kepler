// @file The planet's grass: one instanced mesh per grass kind (blades + tip faces, two materials), and near tufts' sun shadows.
//
// Kinds come from the seed (gameGrass); their tuft geometry from renderGrassShape; the wind that bends them from
// renderGrassWind.
// The ground under grass takes the blades' color (renderGrass_groundTint), so a meadow looks full.
//
// Shadows: only tufts near the viewer cast, and only from the sun. Each kind has a second instanced mesh (the caster)
// on the sun-only layer, refilled with the near tufts' matrices when the viewer moves (renderGrass_shadows); its depth
// material bends with the same wind, so shadows sway with their blades. Casters shrink over the last stretch of reach,
// so the edge of the shadowed patch fades instead of popping. All grass is in the main view; all grass receives.
import * as THREE from 'three';
import { renderLight_SUN_ONLY_LAYER } from './renderLight';
import type { RenderGrassShapeKind } from './renderGrassShape';
import { renderGrassShape_build } from './renderGrassShape';
import { renderGrassWind_apply, renderGrassWind_depthMaterial, renderGrassWind_sway } from './renderGrassWind';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

export type RenderGrassKind = RenderGrassShapeKind;

/** The planet's grass: kinds, and per cell which kind (index + 1, 0 = none) and how many tufts. */
export interface RenderGrassField {
  kinds: RenderGrassKind[];
  kind: Uint8Array;
  count: Uint8Array;
}

/** The look of a lone `grass` thing (lineups, a thing placed by hand). */
const DEFAULT_KIND: RenderGrassKind = {
  shapeSeed: 7, blades: 9, height: 32, width: 40, levels: 3, profile: 0, spread: 10, lean: 15, bend: 20, stiffness: 50,
  hue: 100, sat: 50, light: 40, tipShape: 0, tipEvery: 0, tipSize: 6, tipHue: 50, tipSat: 70, tipLight: 70, tipShine: 20,
};

/** Tufts nearer than this to the viewer (world units over the ground) cast sun shadows. */
const SHADOW_REACH = 6;
/** Over the last stretch of the reach, casters shrink to nothing (no visible edge). */
const SHADOW_FADE = 2.5;
/** The casters are refilled after the viewer moved this far. */
const SHADOW_STEP = 0.3;

/** One grass kind on the planet: all its tufts (drawn), the near ones (cast), and which tufts each cell holds. */
interface RenderGrassBuilt {
  geometry: THREE.BufferGeometry;
  materials: THREE.Material[];
  all: THREE.InstancedMesh;
  caster: THREE.InstancedMesh;
  /** Cells with this kind, and where their tufts start in `all` (cells[i] holds starts[i] .. starts[i + 1] - 1). */
  cells: Int32Array;
  starts: Int32Array;
}

/** What the last field built, freed when the planet changes. */
let built: RenderGrassBuilt[] = [];
/** The field's frame, each cell's up direction (x, y, z per cell) and the planet's radius; null without grass. */
let planet: { group: THREE.Group; ups: Float32Array; radius: number } | null = null;
/** Where the casters were last filled (in the field's frame); null = none cast. */
let castFrom: THREE.Vector3 | null = null;
const scratch = new THREE.Vector3();

/** One tuft of the default kind (a lone `grass` thing): casts a swaying shadow like any solid thing. */
export function renderGrass_build(): THREE.Object3D {
  const mesh = new THREE.Mesh(renderGrassShape_build(DEFAULT_KIND), renderGrass_materials(DEFAULT_KIND));
  mesh.customDepthMaterial = renderGrassWind_depthMaterial(DEFAULT_KIND); // its shadow sways too (renderBatches keeps it)
  return mesh;
}

/**
 * One cell's grass of a kind on flat ground (parametric lab): `count` tufts placed, turned and sized as on a planet
 * cell. Each tuft is its own mesh, blades and tips named for the hover text; they cast swaying shadows, as near the
 * viewer in the game.
 */
export function renderGrass_patch(kind: RenderGrassKind, count: number, cell = 0): THREE.Group {
  const group = new THREE.Group();
  const geometry = renderGrassShape_build(kind);
  const materials = renderGrass_materials(kind);
  const depth = renderGrassWind_depthMaterial(kind);
  for (let t = 0; t < count; t++) {
    const at = renderGrass_tuft(cell, t, count);
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.position.set(Math.cos(at.angle) * at.distance, 0, Math.sin(at.angle) * at.distance);
    mesh.rotation.y = at.twist;
    mesh.scale.setScalar(at.scale);
    mesh.name = `tuft${t + 1}`;
    mesh.userData.groupNames = ['blades', 'tips'];
    mesh.customDepthMaterial = depth;
    group.add(mesh);
  }
  return group;
}

/**
 * All the planet's grass (none: frees the last planet's): one instanced mesh per kind, each tuft turned, shifted and
 * sized by a hash of its cell, plus its shadow caster.
 */
export function renderGrass_field(world: RenderTerrainInput, field: RenderGrassField | undefined): THREE.Group | null {
  for (const old of built) {
    old.geometry.dispose();
    for (const m of old.materials) m.dispose();
    old.all.dispose();
    old.caster.dispose();
  }
  built = [];
  planet = null;
  castFrom = null;
  if (!field || field.kinds.length === 0) return null;
  const group = new THREE.Group();
  const ups = new Float32Array(field.kind.length * 3);
  field.kinds.forEach((kind, k) => {
    const made = renderGrass_kindMesh(world, field, kind, k, ups);
    if (!made) return;
    const { mesh, geometry, materials, cells, starts, total } = made;
    mesh.receiveShadow = true;
    mesh.userData.noShadowCast = true; // the caster below does it, near the viewer only
    mesh.frustumCulled = false; // spread over the whole planet
    mesh.raycast = () => {}; // never blocks the camera
    // The caster: same tufts (one draw, blades and tips together), seen only by the sun's shadow camera.
    const caster = new THREE.InstancedMesh(geometry, materials[0], total);
    caster.count = 0;
    caster.castShadow = true;
    const depth = renderGrassWind_depthMaterial(kind);
    caster.customDepthMaterial = depth;
    caster.layers.set(renderLight_SUN_ONLY_LAYER);
    caster.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    caster.frustumCulled = false;
    caster.raycast = () => {};
    group.add(mesh, caster);
    built.push({ geometry, materials: [...materials, depth], all: mesh, caster, cells: Int32Array.from(cells), starts: Int32Array.from(starts) });
  });
  planet = { group, ups, radius: world.radius };
  return group;
}

/** One kind's tufts over a planet as an instanced mesh (null when the field has none of it); fills each grassy cell's up. */
function renderGrass_kindMesh(world: RenderTerrainInput, field: RenderGrassField, kind: RenderGrassKind, k: number, ups: Float32Array) {
  let total = 0;
  for (let c = 0; c < field.kind.length; c++) if (field.kind[c] === k + 1) total += field.count[c];
  if (total === 0) return null;
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  const geometry = renderGrassShape_build(kind);
  const materials = renderGrass_materials(kind);
  const mesh = new THREE.InstancedMesh(geometry, materials, total);
  const cells: number[] = [];
  const starts: number[] = [];
  let i = 0;
  for (let c = 0; c < field.kind.length; c++) {
    if (field.kind[c] !== k + 1) continue;
    cells.push(c);
    starts.push(i);
    const up = renderTerrain_cellDirection(world, c);
    ups.set([up.x, up.y, up.z], c * 3);
    tangent.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize();
    bitangent.crossVectors(up, tangent);
    const radius = world.radius + world.ground[c] * world.zUnitSize - 0.04; // roots slightly in the ground (it is not flat)
    const n = field.count[c];
    for (let t = 0; t < n; t++) {
      const at = renderGrass_tuft(c, t, n);
      position.copy(up).multiplyScalar(radius).addScaledVector(tangent, Math.cos(at.angle) * at.distance).addScaledVector(bitangent, Math.sin(at.angle) * at.distance);
      quaternion.setFromUnitVectors(yAxis, up).multiply(twist.setFromAxisAngle(yAxis, at.twist));
      scale.setScalar(at.scale);
      mesh.setMatrixAt(i++, matrix.compose(position, quaternion, scale));
    }
  }
  starts.push(i);
  return { mesh, geometry, materials, cells, starts, total };
}

/**
 * Another body's grass seen from space while its gravity holds the ship (renderBodies): the same tufts, no shadows,
 * kept apart from the entered planet's field. Free it by disposing its meshes' geometries and materials.
 */
export function renderGrass_still(world: RenderTerrainInput, field: RenderGrassField | undefined): THREE.Group | null {
  if (!field || field.kinds.length === 0) return null;
  const group = new THREE.Group();
  const ups = new Float32Array(field.kind.length * 3);
  field.kinds.forEach((kind, k) => {
    const made = renderGrass_kindMesh(world, field, kind, k, ups);
    if (!made) return;
    made.mesh.receiveShadow = true;
    made.mesh.frustumCulled = false;
    made.mesh.raycast = () => {};
    group.add(made.mesh);
  });
  return group;
}

/**
 * Each frame: which tufts cast sun shadows. `focus` (world space) = the viewer on the surface by day; null = none
 * (space, overview, night). Refills the casters only after the viewer moved SHADOW_STEP.
 */
export function renderGrass_shadows(focus: THREE.Vector3 | null): void {
  if (!planet) return;
  if (!focus) {
    if (castFrom) for (const kind of built) kind.caster.count = 0;
    castFrom = null;
    return;
  }
  const local = planet.group.worldToLocal(scratch.copy(focus));
  if (castFrom && castFrom.distanceToSquared(local) < SHADOW_STEP * SHADOW_STEP) return;
  castFrom = (castFrom ?? new THREE.Vector3()).copy(local);
  local.normalize();
  const { ups, radius } = planet;
  const nearest = Math.cos(SHADOW_REACH / radius);
  for (const kind of built) {
    const from = kind.all.instanceMatrix.array;
    const to = kind.caster.instanceMatrix.array;
    let n = 0;
    for (let i = 0; i < kind.cells.length; i++) {
      const c = kind.cells[i] * 3;
      const along = local.x * ups[c] + local.y * ups[c + 1] + local.z * ups[c + 2];
      if (along <= nearest) continue;
      // Shrink about the root (the tuft's origin) over the last SHADOW_FADE of the reach.
      const size = Math.min(1, (SHADOW_REACH - Math.acos(Math.min(1, along)) * radius) / SHADOW_FADE);
      for (let t = kind.starts[i]; t < kind.starts[i + 1]; t++, n++) {
        const a = t * 16;
        const b = n * 16;
        for (let e = 0; e < 12; e++) to[b + e] = from[a + e] * size;
        to[b + 12] = from[a + 12];
        to[b + 13] = from[a + 13];
        to[b + 14] = from[a + 14];
        to[b + 15] = 1;
      }
    }
    kind.caster.count = n;
    const attribute = kind.caster.instanceMatrix;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, n * 16);
    attribute.needsUpdate = true;
  }
}

/**
 * Per cell [r, g, b, amount] (0..1): the color the ground takes under grass (darker than the blades, like their roots)
 * and how much (more tufts = more), for renderTerrain.
 */
export function renderGrass_groundTint(field: RenderGrassField, cellCount: number): Float32Array {
  const tint = new Float32Array(cellCount * 4);
  const colors = field.kinds.map((k) => new THREE.Color().setHSL(k.hue / 360, k.sat / 100, (k.light / 100) * 0.75));
  for (let c = 0; c < cellCount; c++) {
    const kind = field.kind[c];
    if (kind === 0) continue;
    const color = colors[kind - 1];
    tint.set([color.r, color.g, color.b, Math.min(0.8, 0.45 + field.count[c] * 0.12)], c * 4);
  }
  return tint;
}

/** Where tuft t of the n on a cell sits (angle and distance from the cell's middle), its turn and its size. */
function renderGrass_tuft(cell: number, t: number, n: number): { angle: number; distance: number; twist: number; scale: number } {
  const h = renderGrass_hash(cell * 4 + t);
  return {
    angle: ((h & 1023) / 1023) * Math.PI * 2,
    distance: n === 1 ? 0.06 * ((h >> 10) & 3) : 0.1 + (((h >> 10) & 255) / 255) * 0.12,
    twist: (((h >> 18) & 255) / 255) * Math.PI * 2,
    scale: 0.75 + (((h >> 26) & 31) / 31) * 0.55,
  };
}

function renderGrass_hash(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

/** [blade material, tip material] for a kind, both bent by the wind. */
function renderGrass_materials(kind: RenderGrassKind): THREE.MeshStandardMaterial[] {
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
