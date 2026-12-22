// @file Alien dwellings, a placeholder parametric model (decision 0025): a tapered hut with a roof and a dark door, on stilts for sea species; each species' own design from the story's `dwellingSeed`, tinted by the species' hue.
//
// Few parameters on purpose, until real dwellings are designed per habitat and intelligence (dev/TASKS.md). Ranges in
// renderDwelling.config.json; material hues are shifts from the species' hue. Drawing only: the game's rules see a
// dwelling on one cell.
import * as THREE from 'three';
import dwellingConfig from './renderDwelling.config.json';
import { renderModel_material, renderModel_smooth } from './renderModel';
import type { RenderVariationOwn, RenderVariationParam, RenderVariationValues } from './renderVariation';
import { renderVariation_family } from './renderVariation';

const DOOR_COLOR = 0x140c08;

/** Every parameter of a dwelling, in a fixed order. */
export function renderDwelling_params(c = dwellingConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderDwelling_add = (key: string, r: number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  renderDwelling_add('body.radius', c.body.radius, false);
  renderDwelling_add('body.height', c.body.height, false);
  renderDwelling_add('body.segments', c.body.segments, true);
  renderDwelling_add('body.taper', c.body.taper, true);
  params.push({ key: 'roof', min: 0, max: 1, integer: true, bool: true });
  renderDwelling_add('roof.height', c.roof.height, false);
  params.push({ key: 'stilts', min: 0, max: 1, integer: true, bool: true });
  renderDwelling_add('stilts.height', c.stilts.height, false);
  for (const [id, m] of Object.entries(c.materials)) for (const key of ['hue', 'sat', 'light'] as const) renderDwelling_add(`material${id}.${key}`, m[key], true);
  return params;
}

const PARAMS = renderDwelling_params();

/** The keys that change this dwelling: the roof's and stilts' only when it has them. */
export function renderDwelling_used(v: RenderVariationValues, params: readonly RenderVariationParam[] = PARAMS): Set<string> {
  const used = new Set(params.map((p) => p.key));
  if (v.roof !== 1) used.delete('roof.height');
  if (v.stilts !== 1) used.delete('stilts.height');
  return used;
}

/** Each species' dwelling by its group, and the hue it is tinted from (the species' look). */
let family = new Map<number, RenderVariationValues>();
const hues = new Map<number, number>();

/** The run's dwelling designs: one per species that builds (group, seed from the story, its hue, sea species on stilts). */
export function renderDwelling_set(designs: readonly (RenderVariationOwn & { hue: number; sea: boolean })[]): void {
  family = renderVariation_family(PARAMS, (v) => renderDwelling_used(v), 1, [], designs);
  hues.clear();
  for (const d of designs) {
    hues.set(d.group, d.hue);
    if (d.sea) family.get(d.group)!.stilts = 1; // over the water
  }
}

/** The values of a species' dwelling (the placeholder reference when the run has none). */
export function renderDwelling_values(group: number): RenderVariationValues {
  return family.get(group) ?? family.get(0)!;
}

/** A new dwelling (+y up, standing on y = 0, door toward +z) of a species' group. */
export function renderDwelling_build(group: number): THREE.Object3D {
  const dwelling = renderDwelling_fromValues(renderDwelling_values(group), hues.get(group) ?? 30);
  dwelling.name = 'dwelling';
  return dwelling;
}

/** A dwelling from its values (keys of renderDwelling_params), tinted from a hue (0..359). */
export function renderDwelling_fromValues(v: RenderVariationValues, hue: number): THREE.Object3D {
  const renderDwelling_color = (id: number) => new THREE.Color().setHSL((((hue + v[`material${id}.hue`]) % 360) + 360) % 360 / 360, v[`material${id}.sat`] / 100, v[`material${id}.light`] / 100).getHex();
  const wallMaterial = renderModel_material(renderDwelling_color(1));
  const trimMaterial = renderModel_material(renderDwelling_color(2));
  const g = new THREE.Group();
  const renderDwelling_mesh = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, smooth = true) => {
    const mesh = new THREE.Mesh(smooth ? renderModel_smooth(geometry) : geometry, material);
    mesh.name = name;
    g.add(mesh);
    return mesh;
  };
  const radius = v['body.radius'];
  const height = v['body.height'];
  const segments = v['body.segments'];
  const lift = v.stilts === 1 ? v['stilts.height'] : 0;
  if (lift > 0) {
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * (Math.PI / 2);
      const leg = renderDwelling_mesh(`stilt${i + 1}`, new THREE.CylinderGeometry(0.05, 0.06, lift, 5), trimMaterial);
      leg.position.set(Math.cos(a) * radius * 0.7, lift / 2, Math.sin(a) * radius * 0.7);
    }
  }
  const top = radius * (1 - v['body.taper'] / 160);
  renderDwelling_mesh('body', new THREE.CylinderGeometry(top, radius, height, segments), wallMaterial).position.y = lift + height / 2;
  if (v.roof === 1) {
    const roof = renderDwelling_mesh('roof', new THREE.ConeGeometry(top * 1.25, v['roof.height'], segments), trimMaterial);
    roof.position.y = lift + height + v['roof.height'] / 2;
  }
  const doorHeight = Math.min(height * 0.6, 0.7);
  const door = renderDwelling_mesh('door', new THREE.BoxGeometry(Math.min(radius * 0.6, 0.45), doorHeight, 0.06), renderModel_material(DOOR_COLOR), false);
  door.position.set(0, lift + doorHeight / 2, (radius + top) / 2 + 0.02);
  return g;
}
