// @file The waiting room: outdoors at night, the crew in line beside their shut ship behind the robot, a low camera in front of its door; then all of them boarding, the camera moving over to straight ahead of the door meanwhile, and the ship taking off. Only drawing: no game runs here.
//
// Ship, robot and stars are the coming flight's (same seed). Its scene is its own (renderWaitingRoomPlace), as light as
// it can be; it borrows the game's renderer (one canvas). Numbers: renderWaitingRoom.config.json (dialog lab).
import * as THREE from 'three';
import config from './renderWaitingRoom.config.json';
import { crewColors_ROBOT, crewColors_SHIP } from '../../shared/crewColors';
import type { RenderBubblesBubble } from './renderBubbles';
import { renderBubbles_update } from './renderBubbles';
import { renderQuality_frame } from './renderQuality';
import type { RenderRobotFirstLeast } from './renderRobotFirst';
import { renderRobotGame_update } from './renderRobotGame';
import { renderSeeThrough_set } from './renderSeeThrough';
import type { RenderShipDoorGameDoor } from './renderShipDoorGame';
import { renderShipDoorLight_update } from './renderShipDoorLight';
import { renderStars_create, renderStars_setSeed, renderStars_update } from './renderStars';
import { renderWaitingRoomBoard_clear, renderWaitingRoomBoard_left, renderWaitingRoomBoard_limit, renderWaitingRoomBoard_robotWaits, renderWaitingRoomBoard_update } from './renderWaitingRoomBoard';
import type { RenderWaitingRoomCrewPerson } from './renderWaitingRoomCrew';
import { renderWaitingRoomCrew_bubbles, renderWaitingRoomCrew_clear, renderWaitingRoomCrew_objectOf, renderWaitingRoomCrew_update } from './renderWaitingRoomCrew';
import { renderWaitingRoomFar_build, renderWaitingRoomFar_clear, renderWaitingRoomFar_update } from './renderWaitingRoomFar';
import { renderWaitingRoomLift_clear, renderWaitingRoomLift_left, renderWaitingRoomLift_seconds, renderWaitingRoomLift_update } from './renderWaitingRoomLift';
import type { RenderWaitingRoomPlace } from './renderWaitingRoomPlace';
import type { RenderKindsKind } from './renderKinds';
import { renderWaitingRoomPlace_LEVEL as LEVEL, renderWaitingRoomPlace_build, renderWaitingRoomPlace_free, renderWaitingRoomPlace_quality } from './renderWaitingRoomPlace';
import { renderWaitingRoomWipe_clear, renderWaitingRoomWipe_covers, renderWaitingRoomWipe_update } from './renderWaitingRoomWipe';

/** The live config (the dialog lab edits it in place, then calls renderWaitingRoom_rebuild). */
export const renderWaitingRoom_CONFIG = config;

export interface RenderWaitingRoomView {
  /** The coming flight's seed: its stars. */
  starSeed: number;
  /** The story's `crewShipSeed` and `crewRobotSeed`. */
  shipSeed: number;
  robotSeed: number;
  /** What the coming flight's difficulty promises of the robot. */
  robotLeast: RenderRobotFirstLeast;
  /** The kinds of trees behind the ship: Earth's (gameFlora_oak). */
  trees: readonly RenderKindsKind[];
  /** Over the robot and over the ship. */
  robotName: string;
  shipName: string;
  /** Who is in, in crew order. Someone new walks in and joins the line; someone gone walks out. */
  people: readonly RenderWaitingRoomCrewPerson[];
  /** Pixels at the window's sides under a dialog: the scene is centered in the rest. */
  covers: { left: number; right: number };
  /** The host has started: everyone gets into the ship. */
  boards: boolean;
}

/** The robot's and the ship's name tags: an astronaut's tag here is below 0. */
const ROBOT_LABEL = 0;
const SHIP_LABEL = 1;
/** How fast the picture centers again when a dialog goes (per second). */
const SLIDE = 3;

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera;
let crew: THREE.Group;
let stars: THREE.Points;
let place: RenderWaitingRoomPlace | null = null;
/** The seeds of the place as built; '' = build it again at once. */
let builtFor = '';
/** The covers as drawn; null: take the next ones at once. */
let covers: { left: number; right: number } | null = null;
/** The camera's way to its place for the take-off, in time: 0 not set off … 1 there. */
let moved = 0;
const STILL = new THREE.Quaternion();

/** Gives the room the renderer it draws with; the room itself is made when first shown. */
export function renderWaitingRoom_init(shared: THREE.WebGLRenderer): void {
  renderer = shared;
}

/** The room is left: freed; next time everyone but the player is in line already. */
export function renderWaitingRoom_close(): void {
  renderWaitingRoomCrew_clear();
  renderWaitingRoom_raze();
  renderWaitingRoomWipe_clear();
  covers = null;
}

/** Built again with the config as it is now. */
export function renderWaitingRoom_rebuild(): void {
  builtFor = '';
}

/** No boarding of this many people, with the take-off up to the fade, takes longer (seconds). */
export function renderWaitingRoom_boardLimit(people: number): number {
  return renderWaitingRoomBoard_limit(people) + renderWaitingRoomLift_seconds();
}

/** One frame, in place of renderWorld_draw. True once the ship with everyone in it has taken off and the picture may go black. */
export function renderWaitingRoom_draw(view: RenderWaitingRoomView, dt: number): boolean {
  if (!renderer) return false;
  scene ??= renderWaitingRoom_create();
  renderQuality_frame(renderer);
  // Other seeds: swapped once the sheet covers the picture (the first ones, or a changed config: at once).
  const key = `${view.starSeed}/${view.shipSeed}/${view.robotSeed}/${JSON.stringify(view.robotLeast)}`;
  if (!place || builtFor === '' || (key !== builtFor && renderWaitingRoomWipe_covers())) {
    renderWaitingRoom_raze();
    builtFor = key;
    place = renderWaitingRoomPlace_build(view.shipSeed, view.robotSeed, view.robotLeast, view.trees);
    scene.add(place.group);
    scene.background = new THREE.Color(config.place.skyColor);
    renderWaitingRoom_robot(place);
    renderWaitingRoomFar_build(place);
    renderStars_setSeed(stars, view.starSeed);
  }
  renderWaitingRoomPlace_quality(place);
  renderWaitingRoomWipe_update(renderer.domElement.parentElement, key !== builtFor, dt);
  const boards = view.boards && key === builtFor;
  const line = renderWaitingRoomCrew_update(crew, view.people, dt, renderWaitingRoomBoard_robotWaits());
  const gone = renderWaitingRoomLift_update(place, renderWaitingRoomBoard_update(place, line, boards, dt), dt);
  renderRobotGame_update(dt);
  // By what is still left, so it stands there just as the ship leaves the ground, however many board.
  if (boards) moved += (1 - moved) * (dt / (dt + renderWaitingRoomBoard_left(place, line) + renderWaitingRoomLift_left()) || 0);
  const { width, height } = renderWaitingRoom_aim(view.covers, dt);
  renderWaitingRoomFar_update(place, camera, covers ?? view.covers, width, !boards, dt);
  renderShipDoorLight_update(place.doorLight, (place.ship.userData.door as RenderShipDoorGameDoor).model, camera);
  renderStars_update(stars, camera.position, dt, 1, renderer.getPixelRatio(), STILL); // 1 = as in space: no daylight hides them
  renderSeeThrough_set(camera, null); // nobody is followed here: nothing turns see-through
  renderer.render(scene, camera);
  const { robot, ship } = place;
  renderBubbles_update(renderWaitingRoom_tags(view), (id) => (id === ROBOT_LABEL ? robot : id === SHIP_LABEL ? ship : renderWaitingRoomCrew_objectOf(id)), crew, camera, width, height);
  return gone;
}

function renderWaitingRoom_create(): THREE.Scene {
  camera = new THREE.PerspectiveCamera(config.camera.fov, 1, 0.05, 4000);
  crew = new THREE.Group();
  crew.position.y = -LEVEL; // like the stage's: they move by its rules
  stars = renderStars_create();
  return new THREE.Scene().add(crew, stars);
}

/** The place gone; whoever stood there stays. */
function renderWaitingRoom_raze(): void {
  renderWaitingRoomBoard_clear();
  renderWaitingRoomLift_clear();
  renderWaitingRoomFar_clear();
  moved = 0;
  if (place) {
    place.robot.removeFromParent(); // the list of drawn robots drops those without a parent
    renderWaitingRoomPlace_free(place.robot);
    renderWaitingRoomPlace_free(place.group);
  }
  place = null;
}

/** First in line, turned like the rest. */
function renderWaitingRoom_robot({ robot }: RenderWaitingRoomPlace): void {
  robot.position.set(config.line.x, LEVEL, config.line.z);
  robot.rotation.y = (-Math.PI / 2) * (1 - config.line.turn);
}

function renderWaitingRoom_tags({ robotName, shipName }: RenderWaitingRoomView): RenderBubblesBubble[] {
  const tags = renderWaitingRoomCrew_bubbles();
  if (place?.robot.visible) tags.push({ thingId: ROBOT_LABEL, text: robotName, nameColor: crewColors_ROBOT });
  tags.push({ thingId: SHIP_LABEL, text: shipName, nameColor: crewColors_SHIP });
  return tags;
}

/** The camera: low, facing the ship and the line, farther when the part of the window no dialog covers is too narrow for both. While they board it moves (`moved`) to straight ahead of the door, the flight's first view (renderCameraStart). */
function renderWaitingRoom_aim(wanted: RenderWaitingRoomView['covers'], dt: number): { width: number; height: number } {
  const canvas = renderer!.domElement;
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const c = config.camera;
  covers ??= { ...wanted };
  const slide = 1 - Math.exp(-SLIDE * dt);
  covers.left += (wanted.left - covers.left) * slide;
  covers.right += (wanted.right - covers.right) * slide;
  const free = Math.max(0.2, (width - covers.left - covers.right) / height);
  const distance = Math.max(c.distance, config.line.z + c.halfWidth / free / Math.tan(THREE.MathUtils.degToRad(c.fov / 2)));
  const end = config.takeOffCamera;
  const t = THREE.MathUtils.smoothstep(moved, 0, 1);
  const x = THREE.MathUtils.lerp(c.center, end.center, t);
  camera.position.set(x, THREE.MathUtils.lerp(c.height, end.height, t), THREE.MathUtils.lerp(distance, end.distance, t));
  camera.lookAt(x, THREE.MathUtils.lerp(c.lookHeight, end.lookHeight, t), 0);
  camera.fov = c.fov;
  camera.aspect = width / height;
  camera.setViewOffset(width, height, (covers.right - covers.left) / 2, 0, width, height); // also updates the projection
  return { width, height };
}
