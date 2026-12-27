// @file The waiting room's astronauts, bareheaded, in line beside the ship behind the robot: each new one walks in and takes their place, one who leaves walks out, and the rest move up.
//
// The line follows the crew's order. Newcomers and leavers walk along a lane in front of the line, so nobody walks
// through anybody. Getting into the ship is renderWaitingRoomBoard's: it takes whoever is first (`boarding`).
import * as THREE from 'three';
import { crewColors_hue } from '../../shared/crewColors';
import config from './renderWaitingRoom.config.json';
import { renderActor_build, renderActor_update } from './renderActor';
import type { RenderBubblesBubble } from './renderBubbles';
import { renderStock_shadows } from './renderStock';
import { renderWaitingRoomPlace_LEVEL as LEVEL, renderWaitingRoomPlace_free } from './renderWaitingRoomPlace';

export interface RenderWaitingRoomCrewPerson {
  id: string;
  /** Over their head; '' = none yet. */
  name: string;
  /** Their crew color ('#rrggbb'). */
  color: string;
  /** This browser's player: walks in when the room opens, the others are in line already. */
  isYou: boolean;
}

export interface RenderWaitingRoomCrewWalker {
  object: THREE.Object3D;
  /** For the name tag: negative, never a game thing's id. */
  labelId: number;
  name: string;
  color: string;
  /** Radians about +y, 0 = toward the camera. */
  yaw: number;
  /** Still on the lane, on the way to their place. */
  entering: boolean;
  leaving: boolean;
  /** Seconds before the first step, so two never walk inside each other. */
  wait: number;
  /** Stands in their place, turned to the ship. */
  ready: boolean;
  /** On the way into the ship, or in it: no longer in line. */
  boarding: boolean;
}

/** Close enough to a point to be there (world units). */
const THERE = 0.02;
const walkers = new Map<string, RenderWaitingRoomCrewWalker>();
let lastLabel = 0;
/** Seconds until the way in is free for the next one. */
let entrance = 0;
/** The room has been filled once since it opened. */
let opened = false;

/** Everybody gone at once. */
export function renderWaitingRoomCrew_clear(): void {
  for (const walker of walkers.values()) renderWaitingRoomPlace_free(walker.object);
  walkers.clear();
  opened = false;
  entrance = 0;
}

/** Each frame: who came, who left, everyone's step. `robotFirst`: the robot still holds the first place. Returns the line, first to last. */
export function renderWaitingRoomCrew_update(group: THREE.Group, people: readonly RenderWaitingRoomCrewPerson[], dt: number, robotFirst: boolean): RenderWaitingRoomCrewWalker[] {
  entrance = Math.max(0, entrance - dt);
  const here = new Set(people.map((p) => p.id));
  for (const [id, walker] of walkers) if (!here.has(id) && !walker.boarding) walker.leaving = true;
  const line: RenderWaitingRoomCrewWalker[] = [];
  const first = config.line.x + (robotFirst ? config.line.robotGap : 0);
  for (const person of people) {
    let walker = walkers.get(person.id);
    if (!walker) walkers.set(person.id, (walker = renderWaitingRoomCrew_add(group, person, opened || person.isYou, first + line.length * config.line.spacing)));
    if (walker.leaving) Object.assign(walker, { leaving: false, entering: true }); // back again before they were gone
    walker.name = person.name;
    if (walker.color !== person.color) renderWaitingRoomCrew_recolor(group, walker, person.color);
    if (!walker.boarding) line.push(walker);
  }
  opened ||= people.length > 0;

  line.forEach((walker, i) => renderWaitingRoomCrew_step(walker, first + i * config.line.spacing, dt));
  for (const [id, walker] of walkers) {
    if (!walker.leaving) continue;
    if (renderWaitingRoomCrew_leave(walker, dt)) continue;
    renderWaitingRoomPlace_free(walker.object);
    walkers.delete(id);
  }
  return line;
}

/** Name tags, in the crew's colors. */
export function renderWaitingRoomCrew_bubbles(): RenderBubblesBubble[] {
  return [...walkers.values()].filter((w) => w.name && w.object.visible).map((w) => ({ thingId: w.labelId, text: w.name, nameColor: w.color, height: config.crew.nameHeight }));
}

export function renderWaitingRoomCrew_objectOf(labelId: number): THREE.Object3D | undefined {
  for (const walker of walkers.values()) if (walker.labelId === labelId) return walker.object;
  return undefined;
}

/** Where people come from and go to: past the end of the longest line, outside the picture. */
function renderWaitingRoomCrew_outside(): number {
  return config.camera.center + config.camera.halfWidth + config.line.enter;
}

/** Someone new: outside, about to walk in, or already in their place. */
function renderWaitingRoomCrew_add(group: THREE.Group, person: RenderWaitingRoomCrewPerson, walks: boolean, x: number): RenderWaitingRoomCrewWalker {
  const { z, lane } = config.line;
  const walker: RenderWaitingRoomCrewWalker = {
    object: renderWaitingRoomCrew_astronaut(group, person.color), labelId: --lastLabel, name: person.name, color: person.color,
    yaw: walks ? -Math.PI / 2 : renderWaitingRoomCrew_facing(), entering: walks, leaving: false, wait: walks ? entrance : 0, ready: false, boarding: false,
  };
  walker.object.position.set(walks ? renderWaitingRoomCrew_outside() : x, LEVEL, walks ? z + lane : z);
  if (walks) entrance += config.crew.apart;
  return walker;
}

/** Toward the ship, turned to the camera by the config's share. */
function renderWaitingRoomCrew_facing(): number {
  return (-Math.PI / 2) * (1 - config.line.turn);
}

/** In line: along the lane to abreast of their place, then into it; moves up when the line does. */
function renderWaitingRoomCrew_step(walker: RenderWaitingRoomCrewWalker, x: number, dt: number): void {
  walker.object.visible = walker.wait <= 0;
  walker.wait = Math.max(0, walker.wait - dt);
  if (walker.wait > 0) return;
  const { z, lane } = config.line;
  if (walker.entering && renderWaitingRoomCrew_walk(walker, x, z + lane, dt)) walker.entering = false;
  walker.ready = !walker.entering && renderWaitingRoomCrew_walk(walker, x, z, dt);
  if (walker.ready) renderWaitingRoomCrew_turn(walker, renderWaitingRoomCrew_facing(), dt);
  renderActor_update(walker.object, dt);
}

/** On the way out: onto the lane, then along it. False once outside. */
function renderWaitingRoomCrew_leave(walker: RenderWaitingRoomCrewWalker, dt: number): boolean {
  const lane = config.line.z + config.line.lane;
  const { position } = walker.object;
  const onLane = position.z >= lane - THERE;
  if (walker.wait > 0 || (renderWaitingRoomCrew_walk(walker, onLane ? renderWaitingRoomCrew_outside() : position.x, lane, dt) && onLane)) return false;
  renderActor_update(walker.object, dt);
  return true;
}

/** One frame's walk straight to a point, facing it. True when there. */
function renderWaitingRoomCrew_walk(walker: RenderWaitingRoomCrewWalker, x: number, z: number, dt: number): boolean {
  const { position } = walker.object;
  const [dx, dz] = [x - position.x, z - position.z];
  const left = Math.hypot(dx, dz);
  const step = Math.min(left, config.crew.walkSpeed * dt);
  if (left <= THERE) return true;
  position.x += (dx / left) * step;
  position.z += (dz / left) * step;
  renderWaitingRoomCrew_turn(walker, Math.atan2(dx, dz), dt);
  return left - step <= THERE;
}

function renderWaitingRoomCrew_turn(walker: RenderWaitingRoomCrewWalker, yaw: number, dt: number): void {
  const turn = Math.atan2(Math.sin(yaw - walker.yaw), Math.cos(yaw - walker.yaw));
  walker.yaw += turn * Math.min(1, dt * 10);
  walker.object.rotation.set(0, walker.yaw, 0);
}

function renderWaitingRoomCrew_astronaut(group: THREE.Group, color: string): THREE.Object3D {
  const object = renderActor_build(crewColors_hue(color), false); // no chest lamp: the moon lights them
  renderStock_shadows(object);
  group.add(object);
  return object;
}

/** The crew order changed (someone before them left): a new suit in the same place. */
function renderWaitingRoomCrew_recolor(group: THREE.Group, walker: RenderWaitingRoomCrewWalker, color: string): void {
  const old = walker.object;
  walker.object = renderWaitingRoomCrew_astronaut(group, color);
  walker.object.position.copy(old.position);
  walker.object.rotation.copy(old.rotation);
  walker.object.visible = old.visible;
  renderWaitingRoomPlace_free(old);
  walker.color = color;
}
