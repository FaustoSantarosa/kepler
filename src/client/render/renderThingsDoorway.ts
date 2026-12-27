// @file Anyone on their way in and out of a ship's door, drawn (view only): the leap down, and the walk round to the door with the jump onto its plate. The rules only count the ticks (gameShipDoor).
//
// Nothing here is the crew's own: the ship gives its plate (renderShipPlate, on every ship), the boarder its height,
// the passage its times. Distances are from the plate's edge at the door outward, for a body as tall as an astronaut
// (others: in proportion); heights are shares of the plate's top. The gap between edge and hull is crossed on the plate.
// Bodies with a rig move by the actions "leap" and "flop" (or "climb", CLIMBS) (renderActorMotion.config.json), in the passage's time.
// Moments of both ways fall on the music when it is heard (renderSnap): feet on the ground, hands on the plate, body on it.
import * as THREE from 'three';
import { config_TICK_RATE_HZ } from '../../shared/config';
import { renderActor_play } from './renderActor';
import { renderCells_ground } from './renderCells';
import { type RenderShipPlatePlate, renderShipPlate_edge, renderShipPlate_reach } from './renderShipPlate';
import { renderThingsHover_note, renderThingsHover_step } from './renderThingsHover';
import { type RenderSnapWay, renderSnap_new, renderSnap_step, renderSnap_wait } from './renderSnap';

/** On the way in (left > 0) or out (< 0): ticks left; the ship's thing id; ticks of the leap, of standing still after it, and of the climb. */
export interface RenderThingsDoorwayPassage {
  ship: number;
  left: number;
  leap: number;
  lock: number;
  climb: number;
  /** It floats through instead (renderThingsHover), in `climb` ticks in or `leap` out. */
  hover?: boolean;
  /** All the ground is as high as the ship's foot, with no planet under it (the waiting room). */
  level?: boolean;
}

interface RenderThingsDoorwayWay {
  inward: boolean;
  /** Seconds since it began as drawn (moved on by `snap`), the walk's part of it (in), and the whole. */
  time: number;
  snap: RenderSnapWay;
  walk: number;
  seconds: number;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  acting: boolean;
  /** Its landing (the last moment of the way) was told to renderThingsDoorway_takeLandings. */
  told: boolean;
  /** Of an astronaut's height. */
  size: number;
  level: boolean;
}

/** The body all numbers here are for (world units): its height, and how high its hands reach. */
const BODY = { height: 1.1, reach: 0.95 };
/** Leap: share of it spent stepping to the edge, where that starts (from the hull) and ends (from the edge), and how high the jump rises. `run`: share of the way out spent walking first, on a plate as wide as the body is tall. */
const STEP = { share: 0.32, from: -0.55, to: 0.05, rise: 0.35, run: 0.22 };
/** One way of getting up onto the plate and in. */
interface RenderThingsDoorwayClimb {
  /** The rig's action played with it (renderActorMotion.config.json). */
  action: 'climb' | 'flop';
  /** [share of its time, feet's distance out, share of the plate's height, rise over that, share of the plate crossed]. */
  path: [number, number, number, number, number][];
  /** From standing to holding the plate's edge, or to lying on the plate. */
  jump: [number, number];
  /** Hangs by its hands after the jump: never lower than they reach the plate from. */
  hangs: boolean;
  /** Moments that fall on the music (shares of its time). */
  hits: number[];
}
/** `flop`: jumps and lands flat over the plate, legs outside its edge, paddles like a swimmer, first on the spot, then in (40 ticks). `hang`, kept for later: jumps short, slips, hangs, heaves itself up, lies over the edge, crawls on, tumbles in (made for 50: config_SHIP_DOOR.climbTicks, and climbSeconds 2.5 in renderWaitingRoom.config.json). */
const CLIMBS: Record<'flop' | 'hang', RenderThingsDoorwayClimb> = {
  flop: {
    action: 'flop', jump: [0.145, 0.365], hangs: false, hits: [0.365],
    path: [[0, 0.55, 0, 0, 0], [0.145, 0.55, 0, 0, 0], [0.28, 0.45, 1, 0.5, 0], [0.365, 0.3, 1, 0.3, 0], [0.55, 0.3, 1, 0.3, 0], [0.8, 0.1, 1, 0.3, 0.6], [1, -0.7, 1, 0.2, 1]],
  },
  hang: {
    action: 'climb', jump: [0.12, 0.2], hangs: true, hits: [0.2, 0.68],
    path: [
      [0, 0.55, 0, 0, 0], [0.12, 0.55, 0, 0, 0], [0.2, 0.3, 0.6, 0.12, 0], [0.25, 0.26, 0.55, 0, 0], [0.32, 0.28, 0.3, 0, 0], [0.44, 0.27, 0.4, 0, 0], [0.5, 0.28, 0.3, 0, 0],
      [0.6, 0.32, 0.85, 0.05, 0], [0.68, 0.5, 1, 0.05, 0], [0.84, 0.2, 1, 0.05, 0.6], [1, -0.7, 1, 0, 1],
    ],
  },
};
/** The one in use. */
const CLIMB = CLIMBS.flop;

/** A landing is told this long before its hit (seconds), so its sound can start on time. */
const TELL = 0.25;

let landings: { id: number; at: number | null }[] = [];
const ways = new WeakMap<THREE.Object3D, RenderThingsDoorwayWay>();
const up = new THREE.Vector3();
const out = new THREE.Vector3();
const side = new THREE.Vector3();
const ahead = new THREE.Vector3();
const flat = new THREE.Vector3();
const probe = new THREE.Vector3();
const basis = new THREE.Matrix4();
const turn = new THREE.Quaternion();

const renderThingsDoorway_smooth = (t: number) => t * t * (3 - 2 * t);

/** Each new list: a passage that just began starts its way from where its boarder is drawn now. `height`: how tall it is (0: an astronaut). */
export function renderThingsDoorway_note(object: THREE.Object3D, passage: RenderThingsDoorwayPassage | null | undefined, height: number): void {
  renderThingsHover_note(object, passage?.hover ? passage : null);
  if (passage?.hover) return;
  if (!passage) {
    if (ways.has(object)) object.visible = true;
    ways.delete(object);
    return;
  }
  const inward = passage.left > 0;
  if (ways.get(object)?.inward === inward) return;
  const seconds = (inward ? passage.left : passage.leap) / config_TICK_RATE_HZ;
  const late = inward ? 0 : Math.max(0, passage.leap + passage.left + passage.lock) / config_TICK_RATE_HZ;
  const walk = inward ? Math.max(0, passage.left - passage.climb) / config_TICK_RATE_HZ : 0;
  const snap = renderSnap_new(seconds, inward ? CLIMB.hits.map((share) => walk + share * (seconds - walk)) : [seconds], late);
  ways.set(object, { inward, time: late, snap, walk, seconds, size: height > 0 ? height / BODY.height : 1, position: object.position.clone(), quaternion: object.quaternion.clone(), acting: false, told: false, level: !!passage.level });
}

/** Who lands out of a ship or on its plate, and on which hit of the music (its time; null: it lands now, none was aimed at). Empties the list. */
export function renderThingsDoorway_takeLandings(): { id: number; at: number | null }[] {
  const list = landings;
  landings = [];
  return list;
}

/** Each frame, once the boarder stands at its cell: puts it on its way. Returns the seconds of its animation that passed (`dt`, unless the music moves it). */
export function renderThingsDoorway_step(object: THREE.Object3D, ship: THREE.Object3D | undefined, dt: number, id: number): number {
  if (ship && renderThingsHover_step(object, ship, dt)) return dt;
  const way = ways.get(object);
  const plate = ship?.userData.plate as RenderShipPlatePlate | undefined;
  if (!way || !ship || !plate) return dt;
  const passed = renderSnap_step(way.snap, dt);
  way.time = way.snap.drawn;
  const wait = way.snap.hits.length === 1 ? renderSnap_wait(way.snap) : null;
  if (!way.told && (way.snap.hits.length === 0 || (wait !== null && wait < TELL))) {
    landings.push({ id, at: wait !== null ? way.snap.target : null });
    way.told = true;
  }
  if (!way.inward && way.snap.hits.length === 0) {
    if (way.acting) renderActor_play(object, 'land');
    way.acting = false;
    return dt; // stands on its cell until the rules let it go
  }
  up.set(0, 1, 0).applyQuaternion(ship.quaternion);
  out.set(0, 0, 1).applyQuaternion(ship.quaternion);
  side.crossVectors(up, out);
  if (!way.inward) renderThingsDoorway_leap(object, ship, plate, way);
  else if (way.time < way.walk) renderThingsDoorway_walk(object, ship, plate, way);
  else renderThingsDoorway_climb(object, ship, plate, way);
  return passed;
}

function renderThingsDoorway_leap(object: THREE.Object3D, ship: THREE.Object3D, plate: RenderShipPlatePlate, way: RenderThingsDoorwayWay): void {
  const edge = renderShipPlate_edge(plate);
  const run = STEP.run * Math.min(1, (edge - plate.hull) / way.size); // a wide plate is walked before the leap
  const t = (way.time / way.seconds - run) / (1 - run);
  if (!way.acting && t >= 0) {
    renderActor_play(object, 'leap', 0, way.seconds * (1 - run));
    way.acting = true;
  }
  const reached = Math.min(1, way.time / way.seconds / (run + STEP.share * (1 - run)));
  const start = Math.max(0, plate.hull + STEP.from * way.size);
  flat.copy(ship.position).addScaledVector(up, plate.top).addScaledVector(out, start + (edge + STEP.to * way.size - start) * reached);
  const air = Math.max(0, (t - STEP.share) / (1 - STEP.share));
  object.userData.airborne = air > 0;
  // Along the ground evenly, up and down as thrown: from the sill over `rise` to the ground.
  const fall = air * air;
  const height = flat.length() + (object.position.length() - flat.length()) * fall + STEP.rise * way.size * 4 * air * (1 - air);
  object.position.lerpVectors(flat, object.position, air).setLength(height);
  renderThingsDoorway_face(object, out, up, 1 - air);
}

/** Round the hull at a walking pace, on the ground, to in front of the door. */
function renderThingsDoorway_walk(object: THREE.Object3D, ship: THREE.Object3D, plate: RenderShipPlatePlate, way: RenderThingsDoorwayWay): void {
  const t = renderThingsDoorway_smooth(way.time / way.walk);
  flat.subVectors(way.position, ship.position);
  const [x, z] = [flat.dot(side), flat.dot(out)];
  const from = Math.atan2(x, z);
  const angle = from * (1 - t);
  const stand = CLIMB.path[0][1] * way.size;
  const straight = Math.hypot(x, z) + (renderShipPlate_edge(plate) + stand - Math.hypot(x, z)) * t;
  const reach = Math.max(straight, renderShipPlate_reach(plate, angle) + stand * 0.6); // round the plate's corners, not through them
  object.position.copy(ship.position).addScaledVector(side, Math.sin(angle) * reach).addScaledVector(out, Math.cos(angle) * reach);
  object.position.setLength(renderThingsDoorway_ground(object.position, ship, way.level));
  ahead.set(0, 0, 0).addScaledVector(side, -Math.sign(from) * Math.cos(angle)).addScaledVector(out, Math.sign(from) * Math.sin(angle));
  // Turns toward the door at the end; at the start from the way it faced.
  const last = Math.max(0, (t - 0.8) / 0.2);
  ahead.lerp(probe.copy(out).negate(), Math.abs(from) < 0.3 ? 1 : last).normalize();
  renderThingsDoorway_face(object, ahead, up, 1);
  if (way.time < 0.2) object.quaternion.slerpQuaternions(way.quaternion, turn.copy(object.quaternion), way.time / 0.2);
}

function renderThingsDoorway_climb(object: THREE.Object3D, ship: THREE.Object3D, plate: RenderShipPlatePlate, way: RenderThingsDoorwayWay): void {
  const seconds = way.seconds - way.walk;
  if (!way.acting) renderActor_play(object, CLIMB.action, 0, seconds);
  way.acting = true;
  const t = Math.min(1, (way.time - way.walk) / seconds);
  object.visible = t < 0.98; // inside, until the rules put it there
  const next = Math.max(1, CLIMB.path.findIndex(([at]) => at >= t));
  const [a, b] = [CLIMB.path[next - 1], CLIMB.path[next]];
  const s = renderThingsDoorway_smooth((t - a[0]) / (b[0] - a[0]));
  const [reach, share, rise, crossed] = [1, 2, 3, 4].map((k) => a[k] + (b[k] - a[k]) * s);
  const edge = renderShipPlate_edge(plate);
  object.position.copy(ship.position).addScaledVector(out, Math.max(0, edge - (edge - plate.hull) * crossed + reach * way.size));
  const ground = renderThingsDoorway_ground(object.position, ship, way.level);
  const sill = probe.copy(ship.position).addScaledVector(up, plate.top).length();
  // Once it holds on: never lower than its hands reach the plate from.
  const [from, to] = CLIMB.jump;
  const hang = CLIMB.hangs ? renderThingsDoorway_smooth(Math.max(0, Math.min(1, (t - from) / (to - from)))) : 0;
  const low = Math.max(0, sill - ground - BODY.reach * way.size) * hang;
  object.position.setLength(ground + Math.max(low, (sill - ground) * share) + rise * way.size);
  object.userData.airborne = t > from;
  renderThingsDoorway_face(object, probe.copy(out).negate(), up, 1);
}

/** Height (from the planet's center) of the ground under a point, the ship's foot where there is none. */
function renderThingsDoorway_ground(point: THREE.Vector3, ship: THREE.Object3D, level: boolean): number {
  return (level ? null : renderCells_ground(point)) ?? ship.position.length();
}

/** Turns the object toward `forward`, `share` of the way from its own turn. */
function renderThingsDoorway_face(object: THREE.Object3D, forward: THREE.Vector3, top: THREE.Vector3, share: number): void {
  const x = new THREE.Vector3().crossVectors(top, forward).normalize();
  turn.setFromRotationMatrix(basis.makeBasis(x, top, new THREE.Vector3().crossVectors(x, top)));
  object.quaternion.slerp(turn, share);
}
