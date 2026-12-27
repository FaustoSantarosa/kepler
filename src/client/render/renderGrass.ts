// @file The planet's grass: every tuft of every kind in one instanced mesh, near tufts casting sun shadows (decision 0062).
//
// Kinds come from the seed (gameGrass); their tuft geometry from renderGrassShape, joined into one model by
// renderGrassModel; the wind from renderGrassWind. The ground under grass takes the blades' color
// (renderGrass_groundTint), so a meadow looks full.
//
// Shadows: only tufts near the viewer cast, and only from the sun. They are the first instances of the mesh, so the
// sun's shadow map draws just those, and the lamps' none; the depth material bends with the same wind and shrinks tufts
// over the last stretch of reach, so the edge of the shadowed patch fades. All grass is in the main view; all receives.
// Tufts are stored by chunk; chunks behind the horizon are not drawn (renderGrassChunks, decision 0043).
import * as THREE from 'three';
import { renderBiota_clear, renderBiota_set } from './renderBiota';
import { type RenderGrassChunks, type RenderGrassChunksField, renderGrassChunks_balls, renderGrassChunks_build, renderGrassChunks_near, renderGrassChunks_order, renderGrassChunks_track } from './renderGrassChunks';
import { renderLight_SUN_ONLY_LAYER } from './renderLight';
import { type RenderGrassModel, renderGrassModel_build, renderGrassModel_free } from './renderGrassModel';
import type { RenderGrassShapeKind } from './renderGrassShape';
import { renderGrassShape_build } from './renderGrassShape';
import { renderGrassTuft_materials, renderGrassTuft_place } from './renderGrassTuft';
import { renderGrassWind_depthMaterial } from './renderGrassWind';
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
/** The tufts that may cast are picked again after the viewer moved this far; they are picked this much farther. */
const SHADOW_STEP = 0.5;

/** A CB's whole field, built once and kept by the CB's key (renderGrass_prepare). */
interface RenderGrassMade {
  group: THREE.Group;
  field: RenderGrassChunksField;
  model: RenderGrassModel;
  /** Tufts of each kind. */
  totals: number[];
  radius: number;
  chunks: RenderGrassChunks;
}

/** The run's fields by CB; `loose`: the shown one when it has no key (labs), freed when the planet changes. */
const stock = new Map<string, RenderGrassMade>();
let loose: RenderGrassMade | null = null;
/** The shown field; null without grass. */
let planet: RenderGrassMade | null = null;
/** Where the casting tufts were last picked (the field's frame); null = none cast. */
let castFrom: THREE.Vector3 | null = null;
const scratch = new THREE.Vector3();

/** One tuft of the default kind (a lone `grass` thing): casts a swaying shadow like any solid thing. */
export function renderGrass_build(): THREE.Object3D {
  const mesh = new THREE.Mesh(renderGrassShape_build(DEFAULT_KIND), renderGrassTuft_materials(DEFAULT_KIND));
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
  const materials = renderGrassTuft_materials(kind);
  const depth = renderGrassWind_depthMaterial(kind);
  for (let t = 0; t < count; t++) {
    const at = renderGrassTuft_place(cell, t, count);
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

/** Builds a CB's field ahead and keeps it for the run (nothing shown yet); null = no grass there. */
export function renderGrass_prepare(world: RenderTerrainInput, field: RenderGrassField | undefined, key: string): THREE.Group | null {
  let made = stock.get(key) ?? null;
  if (!made && (made = renderGrass_make(world, field))) stock.set(key, made);
  return made?.group ?? null;
}

/** Frees every kept field (another run). */
export function renderGrass_forget(): void {
  for (const made of stock.values()) renderGrass_free(made);
  stock.clear();
}

/** Shows a planet's grass (none: null) in place of the last one's; `key`: the CB's, its field built ahead or kept from now on. */
export function renderGrass_field(world: RenderTerrainInput, field: RenderGrassField | undefined, key = ''): THREE.Group | null {
  if (loose) renderGrass_free(loose);
  loose = null;
  planet = null;
  castFrom = null;
  renderGrassChunks_track(null, null, null);
  renderBiota_clear('field');
  if (key) renderGrass_prepare(world, field, key);
  const made = key ? (stock.get(key) ?? null) : (loose = renderGrass_make(world, field));
  if (!made) return null;
  made.totals.forEach((total, k) => {
    if (total > 0) renderBiota_set({ key: `grass:${k}`, family: 'field', triangles: made.model.triangles[k], draws: k === made.totals.findIndex((t) => t > 0) ? 2 : 0, shadow: true, total });
  });
  planet = made;
  renderGrassChunks_track(made.group, made.field, made.chunks);
  return made.group;
}

function renderGrass_free(made: RenderGrassMade): void {
  renderGrassModel_free(made.model);
  made.field.all.dispose();
}

/** A whole field: one instanced mesh, each tuft turned, shifted and sized by a hash of its cell. */
function renderGrass_make(world: RenderTerrainInput, grass: RenderGrassField | undefined): RenderGrassMade | null {
  if (!grass || grass.kinds.length === 0) return null;
  const totals = grass.kinds.map(() => 0);
  for (let c = 0; c < grass.kind.length; c++) if (grass.kind[c] > 0) totals[grass.kind[c] - 1] += grass.count[c];
  const total = totals.reduce((sum, n) => sum + n, 0);
  if (total === 0) return null;
  const chunks = renderGrassChunks_build(world, grass.kind);
  const { order, ranges } = renderGrassChunks_order(chunks, grass.kind, grass.count);
  const { source, kind, first } = renderGrass_tufts(world, grass, order, total);
  const model = renderGrassModel_build(grass.kinds, world.radius, SHADOW_REACH, SHADOW_FADE);
  model.geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(kind.slice(), 1).setUsage(THREE.DynamicDrawUsage));
  const all = new THREE.InstancedMesh(model.geometry, [model.material, model.material], total);
  all.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  (all.instanceMatrix.array as Float32Array).set(source); // all drawn until the first renderGrassChunks_view
  all.frustumCulled = false; // spread over the whole planet
  all.raycast = () => {}; // never blocks the camera
  all.receiveShadow = true;
  all.castShadow = true;
  all.customDepthMaterial = model.depth;
  const field: RenderGrassChunksField = { all, source, kind, first, ranges, near: 0, full: total, balls: renderGrassChunks_balls(source, ranges), model };
  // Two draws of the one mesh: the full tufts (the first ones), then the far ones in their simple shape. The sun's
  // shadow map gets the near tufts only, in full; a lamp's none.
  let drawn = 0;
  const renderGrass_isFull = (part: unknown): boolean => (part as THREE.GeometryGroup).materialIndex === 0;
  all.onBeforeRender = (...[, , , , , part]) => {
    drawn = all.count;
    if (renderGrass_isFull(part)) all.count = Math.min(drawn, field.full);
    else if (field.full >= drawn) all.count = 0;
  };
  all.onBeforeShadow = (...[, , , shadowCamera, , , part]) => {
    drawn = all.count;
    all.count = castFrom && renderGrass_isFull(part) && shadowCamera.layers.isEnabled(renderLight_SUN_ONLY_LAYER) ? field.near : 0;
  };
  all.onAfterRender = all.onAfterShadow = () => {
    all.count = drawn;
  };
  const group = new THREE.Group();
  group.add(all);
  return { group, field, model, totals, radius: world.radius, chunks };
}

/** Every tuft's matrix (16 floats) and kind, cell after cell in this order. */
function renderGrass_tufts(world: RenderTerrainInput, field: RenderGrassField, order: number[], total: number): { source: Float32Array; kind: Float32Array; first: Uint8Array } {
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  const source = new Float32Array(total * 16);
  const kind = new Float32Array(total);
  const first = new Uint8Array(total);
  let i = 0;
  for (const c of order) {
    const up = renderTerrain_cellDirection(world, c);
    tangent.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize();
    bitangent.crossVectors(up, tangent);
    const radius = world.radius + world.ground[c] * world.zUnitSize - 0.04; // roots slightly in the ground (it is not flat)
    const n = field.count[c];
    for (let t = 0; t < n; t++) {
      const at = renderGrassTuft_place(c, t, n);
      position.copy(up).multiplyScalar(radius).addScaledVector(tangent, Math.cos(at.angle) * at.distance).addScaledVector(bitangent, Math.sin(at.angle) * at.distance);
      quaternion.setFromUnitVectors(yAxis, up).multiply(twist.setFromAxisAngle(yAxis, at.twist));
      scale.setScalar(at.scale);
      kind[i] = field.kind[c] - 1;
      first[i] = t % 2 === 0 ? 1 : 0;
      matrix.compose(position, quaternion, scale).toArray(source, i++ * 16);
    }
  }
  return { source, kind, first };
}

/**
 * Each frame: which tufts cast sun shadows. `focus` (world space) = the viewer on the surface by day; null = none
 * (space, overview, night). The shader fades them by their distance; here only the chunks to draw are picked.
 */
export function renderGrass_shadows(focus: THREE.Vector3 | null): void {
  if (!planet) return;
  if (!focus) {
    if (castFrom) renderGrassChunks_near(null, 0);
    castFrom = null;
    return;
  }
  const { group, model, radius } = planet;
  const local = group.worldToLocal(scratch.copy(focus));
  const isFar = !castFrom || castFrom.distanceToSquared(local) >= SHADOW_STEP * SHADOW_STEP;
  if (isFar) castFrom = (castFrom ?? new THREE.Vector3()).copy(local);
  local.normalize();
  model.cast.value.set(local.x, local.y, local.z, radius);
  if (isFar) renderGrassChunks_near(local, (SHADOW_REACH + SHADOW_STEP) / radius);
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
