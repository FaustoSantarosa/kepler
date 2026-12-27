// @file The dome (`base`), a placeholder parametric model (decision 0026): a shell on a ring wall, maybe an airlock and an antenna; the crew's from the story's seed, other missions' as variations of it, alien off-planet domes of their own design.
//
// Few parameters on purpose, so the variation rules work end to end in the game before the real dome is designed
// (dev/TASKS.md). Ranges in renderDome.config.json. Drawing only: the game's rules still see a base on one cell.
import * as THREE from 'three';
import { renderModel_material, renderModel_smooth } from './renderModel';
import domeConfig from './renderDome.config.json';
import type { RenderVariationAsk, RenderVariationOwn, RenderVariationParam, RenderVariationValues } from './renderVariation';
import { renderVariation_family, renderVariation_reference } from './renderVariation';

/** Mixed into the game's seed, so the dome's numbers are not the ship's or the planet's. */
const SALT = 0x3d0e51;
/** A lit door on the wall's front, or at the airlock's outer end. */
const DOOR = { width: 0.45, height: 0.65, color: 0xffd27a, glow: 0x805010 };
const ANTENNA_COLOR = 0x6a6f76;

/** Every parameter of a dome, in a fixed order. */
export function renderDome_params(c = domeConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderDome_add = (key: string, r: number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  renderDome_add('shell.radius', c.shell.radius, false);
  renderDome_add('shell.squash', c.shell.squash, false);
  renderDome_add('shell.segments', c.shell.segments, true);
  renderDome_add('shell.rings', c.shell.rings, true);
  renderDome_add('wall.height', c.wall.height, false);
  renderDome_add('wall.flare', c.wall.flare, false);
  params.push({ key: 'airlock', min: 0, max: 1, integer: true, bool: true });
  renderDome_add('airlock.length', c.airlock.length, false);
  renderDome_add('airlock.radius', c.airlock.radius, false);
  params.push({ key: 'antenna', min: 0, max: 1, integer: true, bool: true });
  renderDome_add('antenna.height', c.antenna.height, false);
  for (const [id, m] of Object.entries(c.materials)) for (const key of ['hue', 'sat', 'light'] as const) renderDome_add(`material${id}.${key}`, m[key], true);
  return params;
}

const PARAMS = renderDome_params();

/** The keys that change this dome: an airlock's or antenna's numbers only when it has one. */
export function renderDome_used(v: RenderVariationValues, params: readonly RenderVariationParam[] = PARAMS): Set<string> {
  const used = new Set(params.map((p) => p.key));
  if (v.airlock !== 1) ['airlock.length', 'airlock.radius'].forEach((key) => used.delete(key));
  if (v.antenna !== 1) used.delete('antenna.height');
  return used;
}

/** Each mission's dome values by its group: 0 = the crew's (the reference). */
let family = renderVariation_family(PARAMS, (v) => renderDome_used(v), 1 ^ SALT, []);

/** The crew dome's seed (story `crewDomeSeed`), the variations the run needs (other missions' domes, in timeline order) and alien species' off-planet domes. */
export function renderDome_set(crewSeed: number, asks: readonly RenderVariationAsk[], own: readonly RenderVariationOwn[] = []): void {
  family = renderVariation_family(PARAMS, (v) => renderDome_used(v), crewSeed ^ SALT, asks, own);
}

/** The values of a dome: group 0 is the crew's; another mission's group gives its variation. */
export function renderDome_values(group = 0): RenderVariationValues {
  return family.get(group) ?? family.get(0)!;
}

/** The crew dome of a story seed, without setting it: its numbers and its colors (shell, trim), for the waiting room inside it. */
export function renderDome_design(crewSeed: number): { values: RenderVariationValues; shell: number; trim: number } {
  const values = renderVariation_reference(PARAMS, crewSeed ^ SALT);
  return { values, shell: renderDome_color(values, 1), trim: renderDome_color(values, 2) };
}

const renderDome_color = (v: RenderVariationValues, id: number): number =>
  new THREE.Color().setHSL(v[`material${id}.hue`] / 360, v[`material${id}.sat`] / 100, v[`material${id}.light`] / 100).getHex();

/** A new dome (+y up, standing on y = 0, door toward +z): the crew's, or another mission's by its group. */
export function renderDome_build(group = 0): THREE.Object3D {
  const dome = renderDome_fromValues(renderDome_values(group));
  dome.name = group === 0 ? 'crew dome' : group >= 100 ? 'alien dome' : 'mission dome';
  return dome;
}

/** A dome from its values (parameter keys of renderDome_params): the game's, or the parametric lab's sliders. */
export function renderDome_fromValues(v: RenderVariationValues): THREE.Object3D {
  const shellColor = renderModel_material(renderDome_color(v, 1));
  const trimColor = renderModel_material(renderDome_color(v, 2));
  const radius = v['shell.radius'];
  const wall = v['wall.height'];
  const segments = v['shell.segments'];
  const dome = new THREE.Group();
  dome.name = 'dome';
  const renderDome_mesh = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, smooth = true) => {
    const mesh = new THREE.Mesh(smooth ? renderModel_smooth(geometry) : geometry, material);
    mesh.name = name;
    dome.add(mesh);
    return mesh;
  };
  renderDome_mesh('wall', new THREE.CylinderGeometry(radius, radius * (1 + v['wall.flare'] / 100), wall, segments), trimColor).position.y = wall / 2;
  const shell = renderDome_mesh('shell', new THREE.SphereGeometry(radius, segments, v['shell.rings'], 0, Math.PI * 2, 0, Math.PI / 2), shellColor);
  shell.position.y = wall;
  shell.scale.y = v['shell.squash'] / 100;
  let doorZ = radius;
  let doorY = DOOR.height / 2 + 0.02;
  if (v.airlock === 1) {
    const length = v['airlock.length'];
    const r = Math.max(v['airlock.radius'], DOOR.height / 2 + 0.05);
    const tube = renderDome_mesh('airlock', new THREE.CylinderGeometry(r, r, length + radius * 0.3, segments), trimColor);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, r, radius + length / 2 - radius * 0.15);
    doorZ = radius + length;
    doorY = r;
  }
  if (v.antenna === 1) {
    const height = v['antenna.height'];
    const top = wall + radius * (v['shell.squash'] / 100);
    renderDome_mesh('antenna', new THREE.CylinderGeometry(0.03, 0.03, height, 5), renderModel_material(ANTENNA_COLOR)).position.y = top + height / 2 - 0.05;
  }
  const door = renderDome_mesh('door', new THREE.BoxGeometry(DOOR.width, DOOR.height, 0.08), renderModel_material(DOOR.color, { emissive: DOOR.glow }), false);
  door.position.set(0, doorY, doorZ);
  return dome;
}
