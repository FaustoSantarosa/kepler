// @file Every ship's doors in the game: rolled from the ship's own seed, put into its model, and moved toward how open the game says they are.
import * as THREE from 'three';
import type { RenderShipManeuverVector } from './renderShipManeuver';
import type { RenderShipPlanShip } from './renderShipPlan';
import config from './renderShipDoor.config.json';
import { renderShipDoor_EASES, renderShipDoor_make } from './renderShipDoor';
import { renderShipDoorModel_add } from './renderShipDoorModel';
import { renderVariation_rand } from './renderVariation';

/** Mixed into the ship's paint seed, so the doors' numbers are not the paint's. */
const SALT = 0x3d00a7;
/** Seconds from shut to open, however long the ship's doors take in the lab (the game's rule waits config_SHIP_DOOR.openTicks). */
export const renderShipDoorGame_OPEN_SECONDS = 1.7;

/** In the drawn ship's userData.door. */
export interface RenderShipDoorGameDoor {
  /** The lowest link's turn about the ship's axis (renderShipPlate). */
  turn: number;
  /** 0 shut … 1 open, as drawn. */
  open: number;
  pose(seconds: number): void;
  seconds: number;
  model: THREE.Object3D;
}

/** Puts the doors into the scaled `ship` inside `holder`. Returns the maneuvering vectors, turned with their links. */
export function renderShipDoorGame_add(holder: THREE.Object3D, ship: THREE.Group, plan: RenderShipPlanShip, seed: number): RenderShipManeuverVector[] {
  const rand = renderVariation_rand((Math.round(seed) * 7919) ^ SALT);
  const renderShipDoorGame_in = ([from, to]: number[]) => from + rand() * (to - from);
  const numbers = plan.links.map(() => ({
    kind: Math.floor(rand() * 3), side: rand() < 0.5 ? -1 : 1, wide: rand(), seconds: renderShipDoorGame_in(config.seconds),
    follow: renderShipDoorGame_in(config.follow), ease: Math.floor(rand() * renderShipDoor_EASES.length),
  }));
  const doors = renderShipDoor_make(plan, numbers, config);
  const { hue, sat, light } = config.light;
  const color = { hue: renderShipDoorGame_in(hue), sat: renderShipDoorGame_in(sat), light: renderShipDoorGame_in(light) };
  const pose = renderShipDoorModel_add(ship, plan, doors, seed, color, config);
  pose(0);
  const door: RenderShipDoorGameDoor = { turn: doors.links[0].turn, open: 0, pose, seconds: doors.seconds, model: ship };
  holder.userData.door = door;
  const up = new THREE.Vector3(0, 1, 0);
  return plan.maneuverVectors.map((vector) => {
    const { turn } = doors.links[vector.link];
    const renderShipDoorGame_turn = (v: [number, number, number]) => new THREE.Vector3(...v).applyAxisAngle(up, turn).toArray() as [number, number, number];
    return turn ? { ...vector, position: renderShipDoorGame_turn(vector.position), direction: renderShipDoorGame_turn(vector.direction) } : vector;
  });
}

/** Each frame: moves a ship's doors toward `wanted` (0 shut … 1 open) at their own pace. */
export function renderShipDoorGame_update(holder: THREE.Object3D, wanted: number, dt: number): void {
  const door = holder.userData.door as RenderShipDoorGameDoor | undefined;
  if (!door || door.open === wanted) return;
  const step = dt / renderShipDoorGame_OPEN_SECONDS;
  door.open += Math.max(-step, Math.min(step, wanted - door.open));
  door.pose(door.open * door.seconds);
}
