// @file The robots in the game, and loose parts of them: the crew's generated robot (renderRobotPlan, decision 0032) rolled from the story's seed, other missions' robots as variations of it (decision 0026) and alien species' robots of their own design; their wheels and helices move with them and their sensors turn.
//
// Every number is a parameter of renderRobotDesign_params, rolled inside its range in renderRobotDesign.config.json the
// way the parametric lab's Randomize does. The seeds come from the story (renderRobotGame_set, from renderAssets_set),
// so every browser of a crew draws the same robots. The game's rules see a robot on one cell; what it can do comes from
// its parts (renderRobotGame_kits, handed to the game by the app, decision 0047), and what it lost, fitted or upgraded
// since is in the `body` the game gives (renderRobotGameBody). Its height is kept between MIN_HEIGHT and MAX_HEIGHT world units, and its width under MAX_WIDTH (as built,
// before any fitted part); then every robot, and every loose part of one, is drawn SIZE times that.
import * as THREE from 'three';
import { renderBubbles_top } from './renderBubbles';
import robotConfig from './renderRobotDesign.config.json';
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import { renderRobotDesign_params, renderRobotDesign_used } from './renderRobotDesign';
import type { RenderRobotBuildPart } from './renderRobotBuild';
import type { RenderRobotFirstKind, RenderRobotFirstLeast } from './renderRobotFirst';
import { renderRobotFirst_kind, renderRobotFirst_roll } from './renderRobotFirst';
import { renderMerged_split } from './renderMerged';
import { renderSnap_beat } from './renderSnap';
import type { RenderRobotMotionFound, RenderRobotMotionSensorFound } from './renderRobotMotion';
import { config_ROBOT_REF } from '../../shared/config';
import { renderCharging_update } from './renderCharging';
import { renderSuitLights_update } from './renderSuitLights';
import { renderRobotCharge_blink } from './renderRobotCharge';
import type { RenderRobotGameBodyMade } from './renderRobotGameBody';
import { renderRobotGameBody_build, renderRobotGameBody_grows, renderRobotGameBody_make, renderRobotGameBody_order, renderRobotGameBody_piece, renderRobotGameBody_place } from './renderRobotGameBody';
import { renderRobotMotion_find, renderRobotMotion_sense, renderRobotMotion_sensors, renderRobotMotion_update } from './renderRobotMotion';
import { renderRobotShape_build, renderRobotShape_piece, renderRobotShape_unlit } from './renderRobotShape';
import type { RenderVariationAsk, RenderVariationOwn, RenderVariationValues } from './renderVariation';
import { renderVariation_family, renderVariation_reference } from './renderVariation';

/** Every robot's size, times what the numbers below give (user 2026-12-26). The rules' height goes with it (thingTypes: robot, otherRobot, robotPart). */
const SIZE = 1.6;
/** Before SIZE. */
const MIN_HEIGHT = 0.8;
const MAX_HEIGHT = 1.6;
/** Widest a robot may be (world units across), before SIZE. */
const MAX_WIDTH = 1.4;
/** Mixed into the story's seed, so the robot's numbers are not another asset's. */
const SALT = 0x2b07e1;
/** Groups of whoever left records and has no robots in the run (renderAssets_GONE). */
const GONE = 10000;
/** Slower than this (world units a second) the robot counts as standing still. */
const STILL = 0.05;

/** From one group's seed to the next. */
const REROLL = 0x9e3779b1;

const CONFIG = robotConfig as RenderRobotDesignConfig;
const PARAMS = renderRobotDesign_params(CONFIG);
const renderRobotGame_used = (values: RenderVariationValues) => renderRobotDesign_used(CONFIG, values);

/** Each robot's values by its group: 0 = the crew's (the reference). */
let runSeed = 1 ^ SALT;
let family = renderVariation_family(PARAMS, renderRobotGame_used, 1 ^ SALT, []);
/** Robots built and not yet seen out of the scene (renderRobotGame_update forgets those with no parent). */
const drawn = new Set<THREE.Object3D>();
/** Each group's robot as parts, and its drawn scale (once its mesh was measured). */
const made = new Map<number, RenderRobotGameMade>();

/** The same by their values, for those looked at before they are chosen. */
const bodies = new WeakMap<RenderVariationValues, RenderRobotGameMade>();

type RenderRobotGameMade = RenderRobotGameBodyMade & { scale?: number };

/** What a drawn robot moves each frame (in its holder's userData.robot). */
interface RenderRobotGameMotion {
  units: RenderRobotMotionFound[];
  sensors: RenderRobotMotionSensorFound[];
  /** A part unit in world units, after the robot's scale. */
  partSize: number;
  last: THREE.Vector3 | null;
  group: number;
  fitted: readonly number[];
}

/** A robot printing its last fitted part on itself (renderRobotGame_print). */
export interface RenderRobotGamePrint {
  /** The part, with its solder. */
  piece: THREE.Object3D;
  /** What the new part moves (the body when it stands on new wheels, wheels or helices leveled with it): each from where it was, `share` 0, to its place, 1. */
  settle(share: number): void;
  /** Done: the part moves as the others do. */
  end(): void;
}

/** The crew robot's seed (story `crewRobotSeed`), other missions' variations (timeline order) and alien species' own designs. */
export function renderRobotGame_set(crewSeed: number, least: RenderRobotFirstLeast, asks: readonly RenderVariationAsk[], own: readonly RenderVariationOwn[] = []): void {
  runSeed = crewSeed ^ SALT;
  family = renderVariation_family(PARAMS, renderRobotGame_used, crewSeed ^ SALT, asks, own, renderRobotFirst_roll(CONFIG, PARAMS, crewSeed ^ SALT, least, renderRobotGame_body), renderRobotGame_grows);
  made.clear();
}

/** Whether a robot of these values can grow (renderRobotGrowth). */
function renderRobotGame_grows(values: RenderVariationValues): boolean {
  return renderRobotGameBody_grows(() => renderRobotGame_body(values), 0, []);
}

/** The robot of these values as parts, made once. */
function renderRobotGame_body(values: RenderVariationValues): RenderRobotGameMade {
  let body = bodies.get(values);
  if (!body) bodies.set(values, (body = renderRobotGameBody_make(CONFIG, values)));
  return body;
}

/** A group's robot as parts (built once per run). */
function renderRobotGame_made(group: number): RenderRobotGameMade {
  let robot = made.get(group);
  if (!robot) made.set(group, (robot = renderRobotGame_body(renderRobotGame_values(group))));
  return robot;
}

/** How much a group's robot is scaled to stand on its cell (measured on its mesh as built, the first time). */
function renderRobotGame_scale(group: number): number {
  const own = renderRobotGame_made(group);
  if (own.scale === undefined) {
    const robot = renderRobotShape_build(CONFIG, own.build, renderRobotGame_values(group));
    const size = new THREE.Box3().setFromObject(robot).getSize(new THREE.Vector3());
    const height = Math.max(size.y, 1e-6);
    own.scale = SIZE * Math.min(MAX_WIDTH / Math.max(size.x, size.z, 1e-6), Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, height)) / height);
  }
  return own.scale;
}

/** The values of a robot: group 0 is the crew's; another group a mission's variation or an alien design (the crew's when none was asked); from GONE on, a design only records show, rolled when first asked for. */
export function renderRobotGame_values(group = 0): RenderVariationValues {
  if (group >= GONE && !family.has(group)) family.set(group, renderVariation_reference(PARAMS, runSeed ^ Math.imul(group, REROLL)));
  return family.get(group) ?? family.get(0)!;
}

/** What the game asks about a robot's shape (gameRobotKit_set): where a part would go, whether it can still grow, and its parts by index. */
export const renderRobotGame_SHAPE = {
  place: (group: number, body: readonly number[], code: number) => renderRobotGameBody_place(renderRobotGame_made, group, body, code),
  grows: (group: number, body: readonly number[]) => renderRobotGameBody_grows(renderRobotGame_made, group, body),
  order: (group: number, body: readonly number[]) => renderRobotGameBody_order(renderRobotGame_made, group, body),
};

/** A new robot (+y up, standing on y = 0, facing +z): the crew's, or another group's, as its `fitted` list says (gameRobotKit_body): what it lost and fitted. */
export function renderRobotGame_build(group = 0, fitted: readonly number[] = []): THREE.Object3D {
  const build = renderRobotGameBody_build(renderRobotGame_made, group, fitted);
  const robot = renderRobotShape_build(CONFIG, build, renderRobotGame_values(group));
  const scale = renderRobotGame_scale(group);
  robot.scale.setScalar(scale); // renderRobotShape_build's holder: the things' code may still set the outer object's scale (dying)
  const holder = new THREE.Group();
  holder.name = group === 0 ? 'crew robot' : group >= 100 ? 'alien robot' : 'mission robot';
  holder.add(robot);
  const motion: RenderRobotGameMotion = { units: renderRobotMotion_find(robot), sensors: renderRobotMotion_sensors(robot), partSize: CONFIG.unit * scale, last: null, group, fitted };
  holder.userData.robot = motion;
  if (group === 0) renderBubbles_top(holder);
  holder.userData.labels = SIZE; // its labels stand as much higher (renderBubbles)
  renderRobotGame_stores(robot, group, fitted);
  drawn.add(holder);
  return holder;
}

/** Starts drawing a robot (renderRobotGame_build's) as printing the last of its fitted parts; null when that one found no joint. */
export function renderRobotGame_print(robot: THREE.Object3D): RenderRobotGamePrint | null {
  const motion = robot.userData.robot as RenderRobotGameMotion | undefined;
  const body = robot.children[0]?.children[0];
  if (!motion?.fitted.length || !body) return null;
  const [place, thing] = motion.fitted.slice(-2);
  if (motion.fitted.length < 3 || thing < 0) return null;
  const before = renderRobotGameBody_build(renderRobotGame_made, motion.group, motion.fitted.slice(0, -3));
  const id = place < config_ROBOT_REF ? renderRobotGame_made(motion.group).ids[place - 1] : config_ROBOT_REF + thing;
  const piece = body.children.find((o) => o.userData.partId === id);
  if (!piece) return null;
  const renderRobotGame_merge = renderMerged_split(robot); // the parts move as this one makes room
  robot.updateWorldMatrix(true, true);
  for (const solder of body.children.filter((o) => o.userData.solderTo === id)) piece.attach(solder);
  const was = renderRobotShape_build(CONFIG, before, renderRobotGame_values(motion.group)).children[0];
  const moved = [{ object: body, from: was.position.clone(), to: body.position.clone() }];
  for (const object of body.children) {
    const old = object === piece ? undefined : was.children.find((o) => o.userData.partId !== undefined && o.userData.partId === object.userData.partId);
    if (old && old.position.distanceToSquared(object.position) > 1e-8) moved.push({ object, from: old.position.clone(), to: object.position.clone() });
  }
  // It stays still while it is made: the laser follows its outline.
  const renderRobotGame_still = (found: { object: THREE.Object3D }) => {
    for (let o: THREE.Object3D | null = found.object; o; o = o.parent) if (o === piece) return false;
    return true;
  };
  const { units, sensors } = motion;
  motion.units = units.filter(renderRobotGame_still);
  motion.sensors = sensors.filter(renderRobotGame_still);
  const renderRobotGame_settle = (share: number) => moved.forEach(({ object, from, to }) => object.position.lerpVectors(from, to, share));
  return { piece, settle: renderRobotGame_settle, end: () => (renderRobotGame_settle(1), Object.assign(motion, { units, sensors }), renderRobotGame_merge()) };
}

/** Tells each storage which one it is for the game (renderRobotLoad): those it was built with in the order it loses them, then the fitted ones. */
function renderRobotGame_stores(robot: THREE.Object3D, group: number, body: readonly number[]): void {
  const { ids } = renderRobotGame_made(group);
  const fitted: number[] = [];
  for (let i = body.filter((n) => n < 0).length; i + 2 < body.length; i += 3) fitted.push(body[i + 1] < config_ROBOT_REF ? ids[body[i + 1] - 1] : config_ROBOT_REF + body[i + 2]);
  const renderRobotGame_rank = (id: number) => (fitted.includes(id) ? ids.length + fitted.indexOf(id) : ids.indexOf(id));
  robot.traverse((o) => {
    if (o.name === 'shell') o.userData.store = renderRobotGame_rank(o.parent?.userData.partId as number);
  });
}

/** A loose part of a group's robot (lying on y = 0, at the robot's drawn size), by its value (renderRobotGameBody_piece). */
export function renderRobotGame_piece(group: number, part: number): THREE.Object3D {
  const piece = renderRobotGameBody_piece(renderRobotGame_made(group), part);
  const holder = new THREE.Group();
  holder.name = 'robot part';
  const { object } = renderRobotShape_piece(CONFIG, piece, renderRobotGame_values(group));
  object.scale.setScalar(renderRobotGame_scale(group)); // inside the holder: the things' code may set its scale (dying)
  holder.add(object);
  return holder;
}

/** A group's robot's main computation system, loose: what is left of a dead robot, its lights still on; or off, a black box. */
export function renderRobotGame_memory(group: number, lit: boolean): THREE.Object3D {
  const holder = renderRobotGame_piece(group, renderRobotGame_made(group).pieces.length - 1);
  holder.name = lit ? 'dead robot' : 'black box';
  if (!lit) renderRobotShape_unlit(holder);
  return holder;
}

/** What a part is to the game's rules (config_ROBOT_KINDS). Sensors, grabbers and lasers are built at level 1. */
export interface RenderRobotGameKitPart {
  kind: RenderRobotFirstKind;
  level: number;
}

/** Every group's robot as built, part by part in the order it would lose them, itself last. */
export function renderRobotGame_kits(): Map<number, { parts: RenderRobotGameKitPart[] }> {
  return new Map([...family.keys()].map((group) => [group, { parts: renderRobotGame_made(group).pieces.map(({ part }) => renderRobotGame_kit(part)) }]));
}

function renderRobotGame_kit(part: RenderRobotBuildPart): RenderRobotGameKitPart {
  return { kind: renderRobotFirst_kind(part), level: Math.max(1, part.level) };
}

/** Each frame, after the things moved: every drawn robot's wheels and helices follow how it moved since the last frame, its sensors turn. */
export function renderRobotGame_update(dt: number): void {
  if (dt <= 0) return;
  renderCharging_update(dt);
  renderRobotCharge_blink(dt);
  renderSuitLights_update(dt);
  for (const object of drawn) {
    if (!object.parent) {
      if (object.userData.robotSeen) drawn.delete(object); // removed from the scene (a model just built has no parent yet)
      continue;
    }
    object.userData.robotSeen = true;
    const motion = object.userData.robot as RenderRobotGameMotion;
    if (object.parent.visible) renderRobotGame_move(object, motion, dt);
    else motion.last = null; // waiting in the stock (renderStock)
  }
}

function renderRobotGame_move(object: THREE.Object3D, motion: RenderRobotGameMotion, dt: number): void {
  const step = motion.last ? object.position.clone().sub(motion.last) : new THREE.Vector3();
  motion.last = (motion.last ?? new THREE.Vector3()).copy(object.position);
  // Seen from the robot: the planet's up may not be +y, so take its own axes.
  step.applyQuaternion(object.quaternion.clone().invert());
  step.y = 0;
  const speed = step.length() / dt;
  const move = speed > STILL ? { direction: Math.atan2(step.x, step.z), speed } : { direction: 0, speed: 0 };
  renderRobotMotion_update(motion.units, CONFIG.locomotion.helix, move, motion.partSize, dt);
  renderRobotMotion_sense(motion.sensors, () => true, renderSnap_beat(dt)); // in pushes that end on the music's steps
}
