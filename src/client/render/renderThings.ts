// @file Keeps one transform per visible thing and glides it from cell to cell (renderMotion); lying things draw instanced, held ones and astronauts as their own objects.
//
// Targets are worked out only when a new list of things arrives (once per game tick); each frame only things still
// gliding move, and only types with a moved thing rewrite their instance matrices.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import { renderActor_play, renderActor_update } from './renderActor';
import { type RenderBiotaMoves, type RenderBiotaMovesDeed, renderBiotaMoves_DEEDS, renderBiotaMoves_create, renderBiotaMoves_deed, renderBiotaMoves_step } from './renderBiotaMoves';
import { renderBiotaDead_clear, renderBiotaDead_died, renderBiotaDead_gone, renderBiotaDead_step } from './renderBiotaDead';
import { renderBiotaLeft_init, renderBiotaLeft_step } from './renderBiotaLeft';
import { renderBiotaSkin_tick } from './renderBiotaSkin';
import { renderBatches_draw, renderBatches_init } from './renderBatches';
import { renderCells_typeSize } from './renderCells';
import { renderKinds_key } from './renderKinds';
import { renderHeld_place } from './renderHeld';
import { renderHurt_start, renderHurt_step } from './renderHurt';
import { renderPopOut_update } from './renderPopOut';
import { renderRockBreak_init, renderRockBreak_step } from './renderRockBreak';
import { renderLights_has, renderLights_set } from './renderLights';
import { renderSnap_reach } from './renderSnap';
import { type RenderMotion, renderMotion_create, renderMotion_moveTo, renderMotion_snap, renderMotion_step, renderMotion_turnTo } from './renderMotion';
import { renderShipDoorGame_update } from './renderShipDoorGame';
import { type RenderShipGlide, renderShipGlide_create, renderShipGlide_push, renderShipGlide_step } from './renderShipGlide';
import { type RenderShipStateNow, renderShipState_set } from './renderShipState';
import { type RenderShapesLook, renderShapes_GENERATED } from './renderShapes';
import { renderStock_give, renderStock_shadows, renderStock_take } from './renderStock';
import type { RenderTerrainInput } from './renderTerrain';
import { type RenderThingsDoorwayPassage, renderThingsDoorway_note, renderThingsDoorway_step } from './renderThingsDoorway';
import { type RenderThingsLift, renderThingsLift_flying, renderThingsLift_landing, renderThingsLift_start, renderThingsLift_step } from './renderThingsLift';
import { type RenderThingsBump, renderThingsBump_around } from './renderThingsBump';
import { renderLitter_init } from './renderLitter';
import { renderThingsPlace_floor, renderThingsPlace_ground, renderThingsPlace_same, renderThingsPlace_setTerrain, renderThingsPlace_system } from './renderThingsPlace';
import { renderThingsThrust_update } from './renderThingsThrust';
import { renderThingsToss_start, renderThingsToss_step } from './renderThingsToss';

/** One-shot animations: astronauts', and an ecosystem's individuals'. */
export type RenderThingsAction = RenderActorAction | RenderBiotaMovesDeed | 'die' | 'hurt';

export interface RenderThingsThing {
  id: number;
  typeKey: string;
  cell: number;
  layer: number;
  z: number;
  facing: number;
  holder: number;
  slot: number;
  health: number;
  maxHealth: number;
  playerId: string; color?: string; // the crew: id, and color by seat ('#rrggbb', '' for others)
  team?: number; // other humans (not players) and their ships: their group, 1.. (suit color, ship variation); 0 otherwise
  /** Flying (the ship in space): its position in the solar system (z units). Replaces cell/z. */
  spaceSystem?: [number, number, number] | null;
  /** Flying: its turn in the system frame, quaternion [w, x, y, z] × 16384 (+X nose, +Y top). */
  spaceTurn?: [number, number, number, number] | null;
  /** Astronauts: 0 standing … 100 ducked. */
  crouch?: number;
  /** Astronauts: off the ground (the camera's jump pose). */
  airborne?: boolean;
  big?: number; rise?: number; // times its model's size, and of that its height
  pace?: number; // seconds its hops last (0 or none: not known): the glide's length (renderMotion)
  onBeat?: boolean; // robots: their hops and turns arrive on the music (renderSnap)
  asleep?: boolean; tended?: boolean; // lies down (placeholder pose); its ecosystem moves it, a step at a time: it turns and lands without haste
  caveLamp?: boolean; // astronauts: last stood on a cave's ground: chest lamp on, day or night (renderActor)
  hurt?: boolean; dizzy?: boolean; // astronauts: low on health: the chest lamp shines red; nothing to breathe: renderActorIdle
  /** Disc lights: tank level 0..100, helmet comms damaged, jetpack firing (renderLights). Robot parts: which part (renderShapes_build). */
  level?: number; low?: boolean; battery?: number; // the last two: renderSuitLights
  broken?: boolean; firing?: boolean; fitted?: readonly number[]; // robots: what they lost and fitted (gameRobotKit_body)
  charge?: number; charging?: boolean; load?: { store: number; place: number; size: number } | null; making?: { by: number; elapsed: number } | null; // robots: battery levels left (renderRobotCharge), and whether it, or this ship, is charging one (renderCharging); a thing in a robot's storage (renderRobotLoad); one being crafted (renderRobotCraft)
  cutting?: { rock: number; elapsed: number } | null; mending?: { target: number; part: string; elapsed: number } | null; // a robot cutting a rock, or repairing a ship (renderRobotCut)
  passage?: RenderThingsDoorwayPassage | null; // in a ship's door, on the way in or out
  material?: string; // rocks: what they are made of (renderRocks)
  door?: number; // the crew ship: how open its door is, 0..1 (renderShipDoorGame)
  ship?: RenderShipStateNow | null; // ships: battery and what works (renderShipState)
  maneuver?: number; // the flying ship: maneuvering devices puffing (gameShipFlight_MANEUVER bits; renderThingsManeuver)
}

interface RenderThingsEntry {
  object: THREE.Object3D;
  typeKey: string;
  seen: boolean;
  /** Drawn by its type's instanced meshes (object = transform only, not in the scene). */
  instanced: boolean;
  /** A bump playing on a thing without an animated body: direction from its facing (radians, + = left), 0..1 through. */
  bump: RenderThingsBump | null;
  /** The latest data for it, and what the flying ship's target was worked out from (as text). */
  thing: RenderThingsThing;
  key: string;
  motion: RenderMotion;
  moves: RenderBiotaMoves | null; // an ecosystem's: its body's motions
  /** Gliding in the system frame (flying ship); placed through RenderThingsPlace each frame. */
  flying: boolean;
  ship: RenderShipGlide | null; // the flying ship's own glide, used instead of `motion`; null on the ground
  dirty: boolean; // its transform changed this frame (instanced: its matrix must be rewritten)
  active: boolean; // still gliding or settling (things at rest are skipped)
  /** Take-off or landing: gliding between the ground and its flying pose (renderThingsLift); null when not. */
  lift: RenderThingsLift | null;
}

/**
 * Places the flying ship from its glided system position (z units) and turn (system frame; +X nose, +Y top), in the
 * planet frame now. Given by renderWorld (it knows the drawing tick): renderOrbits_ship.
 */
export type RenderThingsPlace = (system: THREE.Vector3, turn: THREE.Quaternion) => { position: THREE.Vector3; quaternion: THREE.Quaternion };

/** Seconds an ecosystem's individual takes to turn round. */
const CALM = 0.6;

/** Farther than this (world units) in one change is a teleport (respawn, carried away): jump, don't glide. */
const TELEPORT = 4;

const entries = new Map<number, RenderThingsEntry>();
let parent: THREE.Object3D;
let looks = new Map<string, RenderShapesLook>();
let cb = ''; // the CB's key: its batches are kept for the run (renderBatches)
/** Seconds since start (the glides' clock) and the list of things last worked out. */
let clock = 0;
let lastList: readonly RenderThingsThing[] | null = null;
const [scratchPosition, scratchQuaternion] = [new THREE.Vector3(), new THREE.Quaternion()];

export function renderThings_init(scene: THREE.Object3D, terrain: RenderTerrainInput, key = ''): void {
  for (const { object, typeKey, thing, instanced } of entries.values()) {
    parent.remove(object);
    if (!instanced) renderStock_give(cb, typeKey, thing, object); // the crew, its ship and what it carries are wanted again at once
  }
  [parent, cb] = [scene, key];
  renderThingsPlace_setTerrain(terrain);
  renderBiotaLeft_init(scene);
  renderBiotaDead_clear();
  renderRockBreak_init(scene);
  renderLitter_init(scene);
  entries.clear();
  lastList = null;
}

/** Looks of generated species, by type key (after renderThings_init). */
export function renderThings_setLooks(next: Map<string, RenderShapesLook>): void {
  looks = next;
  renderBatches_init(parent, looks, cb);
}

export const renderThings_get = (id: number): THREE.Object3D | undefined => entries.get(id)?.object;
/** How it is drawn: by itself, or by its type's instanced meshes (renderBatches_shape). */
export const renderThings_shown = (id: number): Pick<RenderThingsEntry, 'object' | 'typeKey' | 'instanced'> | undefined => entries.get(id);
/** The backpack someone wears (the crew's is part of the jetpack). */
export const renderThings_pack = (holder: number): THREE.Object3D | undefined => [...entries.values()].find(({ typeKey, thing }) => thing.holder === holder && (typeKey === 'jetpack' || typeKey === 'backpack'))?.object;

/** Starts an action animation on a thing (ignored for things without a body to animate). `die`: `angle` is the height of the ground its body falls to (z units); `hurt` (astronauts): the points lost. */
export function renderThings_play(id: number, action: RenderThingsAction, angle = 0): void {
  if (action === 'die') return renderBiotaDead_died(id, renderThingsPlace_floor(angle), clock);
  const entry = entries.get(id);
  if (!entry) return;
  if (action === 'hurt') {
    if (entry.typeKey === 'astronaut') renderHurt_start(entry.object, [...entries.values()].filter((e) => e.thing.holder === id).map((e) => e.object), angle);
  } else if (action === 'bump' && !entry.object.userData.rig) entry.bump = { angle, time: 0 };
  else if (entry.moves) {
    const deed = action === 'punch' ? 'strike' : action;
    if (renderBiotaMoves_DEEDS.includes(deed)) renderBiotaMoves_deed(entry.moves, deed as RenderBiotaMovesDeed);
  } else renderActor_play(entry.object, action as RenderActorAction, angle);
}

/**
 * Each frame. `things` is worked out again only when a new list arrives (pass the same array between ticks); `place`
 * draws the flying ship (null: no flight shown); `tick`: the game tick the list is from; `biota`: life is seen (not from space).
 */
export function renderThings_update(things: readonly RenderThingsThing[], dt: number, place: RenderThingsPlace | null, tick = 0, biota = true): void {
  clock += dt;
  if (!biota) renderBiotaDead_clear();
  renderBiotaSkin_tick(clock);
  renderHurt_step(dt);
  if (things !== lastList) {
    lastList = things;
    renderThings_retarget(things, place, tick);
  }
  for (const { moves, object, motion, thing } of entries.values()) if (moves) renderBiotaMoves_step(moves, object, motion.velocity.length(), !!thing.asleep, clock);
  renderBiotaLeft_step(clock, dt);
  for (const pass of [false, true]) {
    for (const entry of entries.values()) {
      if ((entry.thing.holder !== 0) !== pass) continue; // world things first, so holders are placed before what they hold
      if (pass) {
        const holder = entries.get(entry.thing.holder);
        renderHeld_place(entry.object, holder?.object, entry.thing.slot, entry.thing.load, holder?.typeKey.startsWith('sp:') ? renderCells_typeSize(holder.typeKey) : undefined);
        renderThingsToss_step(entry.object, dt);
        continue;
      }
      const flying = entry.flying && !!place;
      renderShipDoorGame_update(entry.object, entry.thing.door ?? 0, dt);
      if (!flying && !entry.active && !entry.dirty && !entry.thing.passage && !entry.object.userData.thrusting) {
        renderActor_update(entry.object, dt, (entry.thing.crouch ?? 0) / 100);
        continue;
      }
      const moved = flying || renderMotion_step(entry.motion, clock, dt, true, scratchPosition, scratchQuaternion);
      if (entry.ship) renderShipGlide_step(entry.ship, clock, dt, scratchPosition, scratchQuaternion);
      if (flying) {
        const shown = place(scratchPosition, scratchQuaternion);
        renderThingsLift_flying(entry.thing.id, scratchPosition, scratchQuaternion, shown.position, dt);
        entry.object.position.copy(shown.position);
        entry.object.quaternion.copy(shown.quaternion);
      } else if (moved || entry.dirty || entry.lift || entry.thing.passage) {
        entry.object.position.copy(scratchPosition);
        entry.object.quaternion.copy(scratchQuaternion);
      }
      const acted = entry.thing.passage ? renderThingsDoorway_step(entry.object, entries.get(entry.thing.passage.ship)?.object, dt, entry.thing.id) : dt; // may run faster or slower, with the music
      const lifting = !!entry.lift && !renderThingsLift_step(entry.lift, entry.object, dt); // the last step still moved it: dirty below
      if (entry.object.userData.thrusters) renderThingsThrust_update(entry.object, lifting ? entry.lift : null, scratchPosition, flying ? (entry.thing.maneuver ?? 0) : 0, !!entry.thing.firing); // fires while lifting; puffs while flying
      entry.dirty ||= moved || flying || !!entry.lift || !!entry.thing.passage;
      entry.active = moved || lifting;
      if (!lifting) entry.lift = null;
      renderActor_update(entry.object, acted, (entry.thing.crouch ?? 0) / 100);
    }
  }
  renderThingsBump_around(entries, dt, () => renderBatches_draw(renderPopOut_update([...entries.values(), ...renderBiotaDead_step(clock, dt), ...renderRockBreak_step(entries, things, clock, biota)], dt)));
}

/** A new list of things: create, remove and give new targets to those whose cell, height or facing changed. */
function renderThings_retarget(things: readonly RenderThingsThing[], place: RenderThingsPlace | null, tick: number): void {
  for (const entry of entries.values()) entry.seen = false;
  for (const thing of things) {
    let entry = entries.get(thing.id);
    const drawn = renderKinds_key(thing.typeKey, thing.id, thing.material); // rocks, trees, fruit…: one of the CB's kinds
    // Lying in the world: instanced. Held (it follows a hand), an astronaut (animated body), a ship or dome (generated, each its own) or with lights: its own object.
    const instanced = thing.holder === 0 && thing.typeKey !== 'astronaut' && !renderShapes_GENERATED.includes(thing.typeKey) && !renderLights_has(thing.typeKey);
    if (entry && (entry.typeKey !== drawn || entry.instanced !== instanced || ((entry.thing.fitted?.length || thing.fitted?.length) && `${entry.thing.fitted ?? ''}` !== `${thing.fitted ?? ''}`))) { // a robot lost or fitted a part: built again
      parent.remove(entry.object);
      entries.delete(thing.id);
      entry = undefined;
    }
    const flying = !!thing.spaceSystem && !!place;
    const key = flying ? `s${thing.spaceSystem},${thing.spaceTurn}` : '';
    const changed = !entry || entry.flying !== flying || entry.thing.holder !== 0 || (flying ? key !== entry.key : !renderThingsPlace_same(entry.thing, thing));
    const target = thing.holder !== 0 || !changed ? null : flying ? renderThingsPlace_system(thing) : renderThingsPlace_ground(thing);
    if (!entry) {
      let object: THREE.Object3D;
      if (instanced) object = new THREE.Object3D();
      else {
        object = renderStock_take(drawn, looks.get(thing.typeKey), thing);
        renderStock_shadows(object);
        parent.add(object);
      }
      const start = target ?? { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
      const lift = !flying && thing.holder === 0 && place ? renderThingsLift_landing(thing.id, place) : null; // landed on another body
      entry = { object, typeKey: drawn, seen: true, instanced, bump: null, thing, key, motion: renderMotion_create(start.position, start.quaternion, clock, flying), moves: null, flying, ship: null, dirty: true, active: true, lift };
      const look = instanced ? looks.get(thing.typeKey) : undefined;
      if (look?.plan) entry.moves = renderBiotaMoves_create(object, look.plan, look.size, thing.id, clock);
      object.position.copy(start.position);
      object.quaternion.copy(start.quaternion);
      entries.set(thing.id, entry);
    } else if (target && (entry.flying !== flying || entry.thing.holder !== 0)) {
      const glide = entry.thing.holder === 0 && thing.holder === 0 && flying !== entry.flying;
      entry.lift = glide ? renderThingsLift_start(entry.object, !flying, thing.id) : null; // took off: rise; landed: settle
      renderMotion_snap(entry.motion, target.position, target.quaternion, clock, flying); // took off, landed, or was put down
      entry.dirty = entry.active = true;
    } else if (target) {
      const motion = entry.motion;
      entry.dirty = entry.active = true;
      if (flying) renderMotion_snap(motion, target.position, target.quaternion, clock, true); // drawn by its own glide below
      else if (motion.target.distanceTo(target.position) > TELEPORT) renderMotion_snap(motion, target.position, target.quaternion, clock);
      else {
        const pace = thing.onBeat && thing.pace ? renderSnap_reach(thing.pace) : thing.pace; // robots arrive on the beat
        if (!motion.target.equals(target.position)) renderMotion_moveTo(motion, target.position, clock, pace, thing.tended);
        if (!motion.turnTo.equals(target.quaternion)) renderMotion_turnTo(motion, target.quaternion, clock, thing.onBeat ? pace : thing.tended ? CALM : 0);
      }
    }
    if (!flying) entry.ship = null;
    else { // every tick, changed or not: the glide reads the ticks as its clock
      const pose = target ?? renderThingsPlace_system(thing);
      if (entry.ship) renderShipGlide_push(entry.ship, tick, pose.position, pose.quaternion, clock);
      else entry.ship = renderShipGlide_create(tick, pose.position, pose.quaternion, clock);
    }
    entry.seen = true;
    if (!instanced && !entry.object.userData.thrusters) renderLights_set(entry.object, thing); // ship thrusters: renderThingsThrust
    if (thing.ship) renderShipState_set(entry.object, thing.ship, flying, thing.charging);
    if (thing.load && thing.load.store >= 0 && thing.holder !== entry.thing.holder && entries.get(entry.thing.holder)?.typeKey === 'astronaut') {
      const robot = entries.get(thing.holder)?.object;
      if (robot) renderThingsToss_start(entry.object, entries.get(entry.thing.holder)!.object, robot);
    }
    renderThingsDoorway_note(entry.object, thing.passage, thing.passage && thing.typeKey !== 'astronaut' ? renderCells_typeSize(thing.typeKey).height : 0);
    if (entry.thing.passage && !thing.passage) entry.dirty = true;
    entry.thing = thing;
    entry.key = key;
    entry.flying = flying;
    // Read by renderCamera (duck / jump poses) and renderActor (chest lamp in caves).
    Object.assign(entry.object.userData, { flying, crouch: (thing.crouch ?? 0) / 100, airborne: !!thing.airborne, caveLamp: !!thing.caveLamp, hurt: !!thing.hurt, dizzy: !!thing.dizzy, asleep: !!thing.asleep });
    const dying = thing.maxHealth > 0 && thing.health === 0;
    const scale = dying && thing.typeKey === 'astronaut' ? 0.3 : dying ? 0.6 : (thing.big ?? 1), tall = scale * (thing.rise ?? 1);
    if ((entry.object.scale.y !== tall || entry.object.scale.x !== scale) && thing.holder === 0) {
      if (dying && thing.typeKey === 'astronaut') entry.object.scale.set(1.2, 0.3, 1.2); // collapsed: the end
      else entry.object.scale.set(scale, tall, scale);
      entry.dirty = true;
    }
  }
  for (const [id, entry] of entries) {
    if (entry.seen) continue;
    renderBiotaDead_gone(entry, clock);
    parent.remove(entry.object);
    if (entry.typeKey === 'astronaut' && entry.thing.health !== 0) renderStock_give(cb, entry.typeKey, entry.thing, entry.object); // in the ship: comes out again
    entries.delete(id);
  }
}
