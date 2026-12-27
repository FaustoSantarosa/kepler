// @file The run's biota built ahead, for every CB: grass fields, instanced batches and generated models kept hidden in the scene until the crew lands there.
//
// Filled behind the loading screen (renderStock_biota, once per CB), so a landing builds nothing and the graphics card
// already has it all (renderWarm). Another run (seed or difficulty) frees it. Something not foreseen is built when
// needed, as before. Labs give no key: nothing is kept.
import * as THREE from 'three';
import { renderActor_build, renderActor_hue } from './renderActor';
import { renderBatches_forget, renderBatches_prepare } from './renderBatches';
import { renderCells_typeSize } from './renderCells';
import { renderGrass_forget, renderGrass_prepare } from './renderGrass';
import { renderLight_solidCaster } from './renderLight';
import { renderLights_has } from './renderLights';
import { renderMerged_make } from './renderMerged';
import { type RenderShapesLook, renderShapes_GENERATED, renderShapes_build } from './renderShapes';
import { renderStill_whileHidden } from './renderStill';
import type { RenderWorldScene } from './renderWorld';

/** What tells a thing's model apart, besides its drawn key. */
export interface RenderStockThing {
  typeKey: string;
  team?: number;
  level?: number;
  /** Rocks: what they are made of (renderRocks). */
  material?: string;
  fitted?: readonly number[];
  /** Astronauts: whose suit. */
  playerId?: string;
  color?: string;
}

/** Holds everything waiting (hidden; renderWarm still compiles and draws it). */
const holder = new THREE.Group();
holder.name = 'stock';
holder.visible = false;
renderStill_whileHidden(holder);
/** Generated models waiting, by what they are. Each is used once. */
const models = new Map<string, THREE.Object3D[]>();
let run = '';

/** For renderWorld to add to its scene. */
export function renderStock_holder(): THREE.Group {
  return holder;
}

/** The run a CB's key ("run/body") belongs to starts: another run's stock is freed. */
export function renderStock_run(key: string): void {
  const next = key.split('/')[0];
  if (next === run) return;
  run = next;
  renderGrass_forget();
  renderBatches_forget();
  models.clear();
  holder.clear();
}

/** Builds a CB's biota ahead: its grass, a batch per type lying there, the models drawn one by one (generated, held, its people). `world.key` names the CB. */
export function renderStock_biota(world: RenderWorldScene, things: readonly (RenderStockThing & { holder: number })[]): void {
  const key = world.key ?? '';
  if (!key) return;
  renderStock_run(key);
  const grass = renderGrass_prepare(world, world.grass, key);
  if (grass && !grass.parent) holder.add(grass);
  const counts = new Map<string, number>();
  const kinds = world.kinds ?? [];
  for (const thing of things) {
    if (thing.holder === 0 && thing.typeKey !== 'astronaut' && !kinds.some((kind) => kind.role === thing.typeKey)) renderCells_typeSize(thing.typeKey); // the camera's: measured by building one
    // As renderThings_retarget decides; a held one of the CB's kinds is built when needed.
    const single = thing.holder !== 0 || thing.typeKey === 'astronaut' || renderShapes_GENERATED.includes(thing.typeKey) || renderLights_has(thing.typeKey);
    const own = kinds.some((kind) => kind.role === thing.typeKey);
    if (single && own) continue;
    if (single) renderStock_model(thing, world.looks.get(thing.typeKey));
    else {
      const at = own ? `${thing.typeKey}|${thing.material ?? 'iron'}` : thing.typeKey;
      counts.set(at, (counts.get(at) ?? 0) + 1);
    }
  }
  kinds.forEach((kind, i) => {
    const count = counts.get(`${kind.role}|${kind.material}`);
    if (count) renderBatches_prepare(`${kind.role}~${i}`, key, count, undefined, holder, kind); // drawn keys as renderKinds_key's
  });
  for (const [typeKey, count] of counts) {
    if (!typeKey.includes('|')) renderBatches_prepare(typeKey, key, count, world.looks.get(typeKey), holder);
  }
}

function renderStock_model(thing: RenderStockThing, look: RenderShapesLook | undefined): void {
  const object = renderStock_make(thing.typeKey, look, thing);
  renderStock_shadows(object);
  renderStock_keep(thing, object);
}

/** A model no longer drawn (its CB, `cbKey`, was left) goes back to wait (not of its kinds: they are its own; nor another run's). */
export function renderStock_give(cbKey: string, drawn: string, thing: RenderStockThing, object: THREE.Object3D): void {
  if (run === '' || cbKey.split('/')[0] !== run || drawn !== thing.typeKey) return;
  object.visible = true;
  renderStock_keep(thing, object);
}

function renderStock_keep(thing: RenderStockThing, object: THREE.Object3D): void {
  holder.add(object);
  const key = renderStock_key(thing);
  models.set(key, [...(models.get(key) ?? []), object]);
}

/** A model for a thing: one built ahead if any is left, else a new one. `drawn`: its drawn key (renderKinds_key). */
export function renderStock_take(drawn: string, look: RenderShapesLook | undefined, thing: RenderStockThing): THREE.Object3D {
  return (drawn === thing.typeKey ? models.get(renderStock_key(thing))?.pop() : undefined) ?? renderStock_make(drawn, look, thing);
}

const renderStock_make = (drawn: string, look: RenderShapesLook | undefined, thing: RenderStockThing): THREE.Object3D =>
  thing.typeKey === 'astronaut'
    ? renderActor_build(renderActor_hue(thing.playerId ?? '', thing.team ?? 0, thing.color), !!thing.playerId)
    : renderMerged_make(renderShapes_build(drawn, look, thing.team ?? 0, thing.level ?? 0, thing.fitted));

/** `level` is part of the model only for loose robot parts (which part); for tanks it is a light, set when drawn. */
const renderStock_key = (thing: RenderStockThing): string =>
  `${thing.typeKey}|${thing.team ?? 0}|${thing.typeKey === 'robotPart' ? (thing.level ?? 0) : 0}|${thing.fitted ?? ''}|${thing.playerId ?? ''}|${thing.typeKey === 'astronaut' ? (thing.color ?? '') : ''}`;

/** Solid things cast (sun-facing faces, renderLight_solidCaster) and receive shadows; see-through ones only receive. */
export function renderStock_shadows(object: THREE.Object3D): void {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.castShadow = materials.every((m) => !m.transparent) && !mesh.userData.noShadowCast;
    mesh.receiveShadow = true;
    if (mesh.castShadow) renderLight_solidCaster(materials);
  });
}
