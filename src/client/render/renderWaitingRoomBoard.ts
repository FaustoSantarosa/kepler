// @file Boarding in the waiting room: the ship's door opens, the robot levitates in first, then the crew one by one with the game's clumsy climb, and the door shuts.
import * as THREE from 'three';
import { config_TICK_RATE_HZ } from '../../shared/config';
import config from './renderWaitingRoom.config.json';
import { renderActor_update } from './renderActor';
import { type RenderShipDoorGameDoor, renderShipDoorGame_OPEN_SECONDS as OPEN_SECONDS, renderShipDoorGame_update } from './renderShipDoorGame';
import { type RenderShipPlatePlate, renderShipPlate_edge } from './renderShipPlate';
import { renderSnap_setMusic } from './renderSnap';
import { type RenderThingsHoverRide, renderThingsHover_new, renderThingsHover_pose } from './renderThingsHover';
import { renderThingsDoorway_note, renderThingsDoorway_step, renderThingsDoorway_takeLandings } from './renderThingsDoorway';
import type { RenderWaitingRoomCrewWalker } from './renderWaitingRoomCrew';
import type { RenderWaitingRoomPlace } from './renderWaitingRoomPlace';

interface RenderWaitingRoomBoardClimber {
  walker: RenderWaitingRoomCrewWalker;
  time: number;
  seconds: number;
}

/** Slowest door, one way (renderShipDoorGame opens in 1.7 s), and the longest anyone may still need to walk in, for the time limit. */
const DOOR_SECONDS = 2;
const LATE_SECONDS = 9;
/** The robot's place is free from this share of its way. */
const ROBOT_AWAY = 0.35;

let ride: RenderThingsHoverRide | null = null;
let rideTime = 0;
let climbers: RenderWaitingRoomBoardClimber[] = [];

/** Back to nobody aboard. */
export function renderWaitingRoomBoard_clear(): void {
  ride = null;
  rideTime = 0;
  climbers = [];
}

/** The robot still holds the first place in line: it has not set off, or is only rising. */
export function renderWaitingRoomBoard_robotWaits(): boolean {
  return ride === null || rideTime < config.board.robotSeconds * ROBOT_AWAY;
}

/** No boarding of this many people takes longer (seconds). */
export function renderWaitingRoomBoard_limit(people: number): number {
  const { robotSeconds, climbSeconds } = config.board;
  return DOOR_SECONDS * 2 + robotSeconds + LATE_SECONDS + people * (climbSeconds + 2.5);
}

/** About how many seconds until all of the line are in and the door is shut: exact once the last one has set off. */
export function renderWaitingRoomBoard_left({ ship }: RenderWaitingRoomPlace, line: readonly RenderWaitingRoomCrewWalker[]): number {
  const { doorOpen, robotSeconds, robotAhead, climbSeconds, climbAhead } = config.board;
  const { open } = ship.userData.door as RenderShipDoorGameDoor;
  const robotLeft = ride ? Math.max(0, robotSeconds - rideTime) : Math.max(0, doorOpen - open) * OPEN_SECONDS + robotSeconds;
  const overlap = climbSeconds * (1 - climbAhead);
  const last = climbers.at(-1);
  let next = last ? last.seconds - overlap - last.time : robotLeft - robotSeconds * (1 - robotAhead);
  let end = Math.max(robotLeft, ...climbers.map((one) => one.seconds - one.time));
  const seconds = renderWaitingRoomBoard_ticks(config.line.x, config.line.z, ship) / config_TICK_RATE_HZ; // each sets off from the first place
  for (const { object, wait, entering } of line) {
    const walk = Math.abs(object.position.x - config.line.x) + (entering ? config.line.lane : 0);
    next = Math.max(0, next, wait + walk / config.crew.walkSpeed);
    end = Math.max(end, next + seconds);
    next += seconds - overlap;
  }
  return end + (end > 0 ? 1 : open) * OPEN_SECONDS;
}

/** Each frame, once the line has moved. `boards`: the host has started. True once all are in and the door is shut. */
export function renderWaitingRoomBoard_update(place: RenderWaitingRoomPlace, line: readonly RenderWaitingRoomCrewWalker[], boards: boolean, dt: number): boolean {
  const { ship, robot } = place;
  const c = config.board;
  const door = ship.userData.door as RenderShipDoorGameDoor;
  const robotIn = ride !== null && rideTime >= c.robotSeconds;
  const allIn = robotIn && line.length === 0 && climbers.every((one) => one.time >= one.seconds);
  renderShipDoorGame_update(ship, boards && !allIn ? 1 : 0, dt);
  if (!boards) return false;

  if (!ride && door.open >= c.doorOpen) ride = renderThingsHover_new(robot, place.robotSize);
  else if (ride && !robotIn) renderThingsHover_pose(robot, ship, ride, (rideTime += dt), c.robotSeconds);

  // The next one sets off when the one before is nearly in.
  const last = climbers.at(-1);
  const free = last ? last.time >= last.seconds - c.climbSeconds * (1 - c.climbAhead) : rideTime >= c.robotSeconds * c.robotAhead;
  if (free && line[0]?.ready) climbers.push(renderWaitingRoomBoard_send(line[0], ship));
  renderSnap_setMusic(null); // no music here: a flight's last beat must not pull at the climb
  for (const one of climbers) if (one.time < one.seconds) renderWaitingRoomBoard_climb(one, ship, dt);
  renderThingsDoorway_takeLandings(); // nobody hears them
  return allIn && door.open <= 0;
}

/** The first in line sets off: a walk round to the door as long as their pace needs, then the climb. */
function renderWaitingRoomBoard_send(walker: RenderWaitingRoomCrewWalker, ship: THREE.Object3D): RenderWaitingRoomBoardClimber {
  const climb = renderWaitingRoomBoard_climbTicks();
  const left = renderWaitingRoomBoard_ticks(walker.object.position.x, walker.object.position.z, ship);
  walker.boarding = true;
  renderThingsDoorway_note(walker.object, { ship: 0, left, leap: 0, lock: 0, climb, level: true }, 0);
  return { walker, time: 0, seconds: left / config_TICK_RATE_HZ };
}

/** From there round to the door and in, in ticks. */
function renderWaitingRoomBoard_ticks(x: number, z: number, ship: THREE.Object3D): number {
  const edge = renderShipPlate_edge(ship.userData.plate as RenderShipPlatePlate);
  const away = Math.hypot(x, z);
  const way = Math.hypot(Math.abs(Math.atan2(x, z)) * ((away + edge) / 2), away - edge);
  return Math.ceil((way / config.crew.walkSpeed) * config_TICK_RATE_HZ) + renderWaitingRoomBoard_climbTicks();
}

function renderWaitingRoomBoard_climbTicks(): number {
  return Math.round(config.board.climbSeconds * config_TICK_RATE_HZ);
}

function renderWaitingRoomBoard_climb(one: RenderWaitingRoomBoardClimber, ship: THREE.Object3D, dt: number): void {
  const { object, labelId } = one.walker;
  renderActor_update(object, renderThingsDoorway_step(object, ship, dt, labelId));
  one.time += dt;
  if (one.time < one.seconds) return;
  renderThingsDoorway_note(object, null, 0);
  object.visible = false; // in
}
