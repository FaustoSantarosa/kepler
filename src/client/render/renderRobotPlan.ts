// @file A generated robot whole, from its parameter values: design plan, assembled parts, each level's solid and lights, its joint, arm, sensors, wheels and helices. No 3D (drawn by renderRobotShape). Decision 0032.
import type { RenderRobotArmDesign } from './renderRobotArm';
import { renderRobotArm_design } from './renderRobotArm';
import type { RenderRobotAssemblyRobot, RenderRobotAssemblyWanted } from './renderRobotAssembly';
import { renderRobotAssembly_crosses, renderRobotAssembly_make } from './renderRobotAssembly';
import type { RenderRobotDesignConfig, RenderRobotDesignPlan, RenderRobotDesignShaped, RenderRobotDesignType } from './renderRobotDesign';
import { renderRobotDesign_isFinal, renderRobotDesign_isShaped, renderRobotDesign_levels, renderRobotDesign_make, renderRobotDesign_SHAPED, renderRobotDesign_solid, renderRobotDesign_TYPES } from './renderRobotDesign';
import type { RenderRobotLightsLine } from './renderRobotLights';
import { renderRobotLights_fit } from './renderRobotLights';
import { renderRobotLightsLook_make } from './renderRobotLightsLook';
import type { RenderRobotLocomotionDesign, RenderRobotLocomotionKind, RenderRobotLocomotionUnit } from './renderRobotLocomotion';
import { renderRobotLocomotion_design, renderRobotLocomotion_ground, renderRobotLocomotion_KINDS } from './renderRobotLocomotion';
import { renderRobotLocomotionPlace_box, renderRobotLocomotionPlace_hosts, renderRobotLocomotionPlace_places, renderRobotLocomotionPlace_room, renderRobotLocomotionPlace_side, renderRobotLocomotionPlace_SIDES } from './renderRobotLocomotionPlace';
import type { RenderRobotPartFace, RenderRobotPartNumbers, RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotSensorDesign, RenderRobotSensorType } from './renderRobotSensor';
import { renderRobotSensor_design, renderRobotSensor_TYPES } from './renderRobotSensor';
import type { RenderRobotSensorPlaceUnit } from './renderRobotSensorPlace';
import { renderRobotSensorPlace_crosses, renderRobotSensorPlace_make, renderRobotSensorPlace_partBox } from './renderRobotSensorPlace';
import { renderRobotPart_cube, renderRobotPart_faces } from './renderRobotPart';
import { renderRobotStorage_key, renderRobotStorage_make } from './renderRobotStorage';
import type { RenderVariationValues } from './renderVariation';

/** One level of a type: the same solid and lights for every such part of the robot. */
export interface RenderRobotPlanModel {
  type: RenderRobotDesignType;
  /** 0: a type without levels yet (a cube with no lights). */
  level: number;
  /** The solid as built: bigger than asked when its lights needed the room (null: a storage or the placeholder cube). */
  shape: RenderRobotPartNumbers | null;
  faces: RenderRobotPartFace[];
  /** A storage's closed outside, where its joints stop. */
  hull?: RenderRobotPartFace[];
  /** A storage's inside volume, filled to the brim (part units cubed). */
  capacity?: number;
  /** null: no lights, or no room for them. */
  lights: RenderRobotLightsLine | null;
}

/** The robot's own joint: 1 to 3 prisms side by side, centered on the line between two parts. */
export interface RenderRobotPlanJoint {
  radius: number;
  /** From its axis to its outside. */
  reach: number;
  /** One per prism: its number of sides and its middle, off the joint's axis. */
  prisms: { segments: number; x: number; z: number }[];
}

export interface RenderRobotPlanRobot extends RenderRobotAssemblyRobot {
  design: RenderRobotDesignPlan;
  /** By a part's `key`. Every level of the design, those no part has now included (upgrades). */
  models: Map<string, RenderRobotPlanModel>;
  joint: RenderRobotPlanJoint;
  /** Its one arm, for every grabbing and laser part (renderRobotArm). */
  arm: RenderRobotArmDesign;
  /** Each kind's design at its level, even with none now (it may add one). */
  locomotion: Record<RenderRobotLocomotionKind, RenderRobotLocomotionDesign>;
  units: RenderRobotLocomotionUnit[];
  /** One more helix, sideways and level: only with a helix over the robot, and only adds speed (null: none, or no room). */
  sideHelix: RenderRobotLocomotionUnit | null;
  /** The bottom parts (wheels) and the top parts (helix), indexes. */
  ends: Record<RenderRobotLocomotionKind, number[]>;
  /** How many units of each kind this body can have. */
  allowed: Record<RenderRobotLocomotionKind, number>;
  /** Room beside each kind's units (renderRobotLocomotion_design). */
  room: Record<RenderRobotLocomotionKind, number>;
  /** Each type's design, even with none now (it may add one). */
  sensor: Record<RenderRobotSensorType, RenderRobotSensorDesign>;
  /** The sensors it has, placed. */
  sensors: RenderRobotSensorPlaceUnit[];
  /** Types with a place on this body, had or not. */
  sensorRoom: RenderRobotSensorType[];
  /** Levels whose lights found no room (never with the config as it is). */
  unlit: string[];
}

export function renderRobotPlan_key(type: RenderRobotDesignType, level: number): string {
  return level ? `${type}${level}` : type;
}

/** `v`: a value for every parameter of renderRobotDesign_params. */
export function renderRobotPlan_make(c: RenderRobotDesignConfig, v: RenderVariationValues): RenderRobotPlanRobot {
  const joint = renderRobotPlan_joint(v);
  let design = renderRobotDesign_make(c, v);
  let solids = renderRobotPlan_solids(c, v, design, joint.reach, new Map());
  // A solid grown for its lights is bigger: the plan is fitted again around it, and the lights again on it (it only ever
  // grows), until nothing changes.
  for (let i = 0; i < 8; i++) {
    const sized = new Map([...solids].flatMap(([key, { shape }]) => (shape ? [[key, shape] as const] : [])));
    if (!i && [...sized].every(([key, shape]) => JSON.stringify(shape) === JSON.stringify(renderRobotDesign_solid(v, key)))) break;
    design = renderRobotDesign_make(c, v, sized);
    const again = renderRobotPlan_solids(c, v, design, joint.reach, sized);
    const same = [...again].every(([key, model]) => JSON.stringify(model.shape) === JSON.stringify(sized.get(key)));
    solids = again;
    if (same) break;
  }
  const shells = Array.from({ length: v['count.storage'] }, (_, i) => renderRobotStorage_make(c, v, i + 1));
  const renderRobotPlan_part = (type: RenderRobotDesignType, level: number): RenderRobotAssemblyWanted => ({ type, level, key: renderRobotPlan_key(type, level) });
  const wanted = renderRobotDesign_TYPES.flatMap((type) => Array.from({ length: v[`count.${type}`] }, (_, i): RenderRobotAssemblyWanted => (
    type === 'storage' ? { type, level: shells[i].level, key: renderRobotStorage_key(i + 1) } : renderRobotPlan_part(type, renderRobotDesign_isShaped(type) ? v[`level.${type}${i + 1}`] : 0))));
  // Energy and computation first: every robot has one of each, whatever the config's counts say.
  const renderRobotPlan_first = (type: RenderRobotDesignShaped): RenderRobotAssemblyWanted => {
    const i = wanted.findIndex((part) => part.type === type);
    return i < 0 ? renderRobotPlan_part(type, c.level[type][0]) : wanted.splice(i, 1)[0];
  };
  const [heart, brain] = [renderRobotPlan_first('energy'), renderRobotPlan_first('computation')];
  const assembled = renderRobotAssembly_make(design, [heart, brain, ...wanted], v.assembly);
  const { reach } = joint;

  const body = assembled.parts.map((p) => {
    const box = design.envelope[p.type];
    return { x: p.x, y: p.y, z: p.z, up: box.y + box.mid, down: box.y - box.mid, open: p.type === 'storage', final: renderRobotDesign_isFinal(p.type) };
  });
  // Sensors before locomotion: wheels and helices go beyond them too.
  const sensor = Object.fromEntries(renderRobotSensor_TYPES.map((type) => [type, renderRobotSensor_design(c, v, type, reach)])) as Record<RenderRobotSensorType, RenderRobotSensorDesign>;
  const sensorBody = assembled.parts.map((p) => ({ x: p.x, y: p.y, z: p.z, turn: p.turn, box: design.envelope[p.type], freeTop: p.joined.top === undefined && p.type !== 'storage' && !renderRobotDesign_isFinal(p.type), freeBottom: p.joined.bottom === undefined && !renderRobotDesign_isFinal(p.type),
    freeSides: renderRobotDesign_isFinal(p.type) ? 0 : renderRobotLocomotionPlace_SIDES - (p.joined.left === undefined ? 0 : 1) - (p.joined.right === undefined ? 0 : 1) }));
  const placed = renderRobotSensorPlace_make(renderRobotSensor_TYPES.map((type) => sensor[type]), renderRobotSensor_TYPES.map((type) => v[`${type}.mount`]), sensorBody,
    assembled.joints.map((j): [number, number] => [j.from, j.to]), renderRobotLocomotionPlace_hosts('wheels', body, c.endRange), renderRobotLocomotionPlace_hosts('helix', body, c.endRange)[0], c.clearance);
  const sensors = placed.filter((unit) => v[`has.${unit.type}`] === 1);
  const reached = [...body, ...sensors.map(({ box }) => ({ x: box.x, y: box.y, z: box.z, up: box.hy, down: box.hy, open: true, final: true }))];
  const renderRobotPlan_locomotion = (kind: RenderRobotLocomotionKind) => {
    const hosts = renderRobotLocomotionPlace_hosts(kind, body, c.endRange);
    const room = renderRobotLocomotionPlace_room(hosts, body, c.clearance);
    const made = renderRobotLocomotion_design(c, v, kind, v[`level.${kind}`], reach, room);
    const places = renderRobotLocomotionPlace_places(made, hosts, reached, c.clearance, (unit) => !assembled.parts.some((part, i) => i !== unit.host && renderRobotAssembly_crosses(design, assembled.parts[unit.host], unit, part))
      && !sensors.some((s) => renderRobotSensorPlace_crosses(s.box, assembled.parts[unit.host], unit)));
    return { made, hosts, room, places };
  };
  const [wheels, helix] = renderRobotLocomotion_KINDS.map(renderRobotPlan_locomotion);
  const locomotion = { wheels: wheels.made, helix: helix.made };
  const ends = { wheels: wheels.hosts, helix: helix.hosts };
  const allowed = { wheels: wheels.places.length, helix: helix.places.length };
  const room = { wheels: wheels.room, helix: helix.room };
  const units = [...wheels.places.slice(0, v['count.wheels']), ...helix.places.slice(0, v['count.helix'])];

  // Clear of every place a unit or a sensor may get, not only of those it has: they can always be added.
  const uprights = [...wheels.places, ...helix.places];
  const boxes = sensorBody.map(renderRobotSensorPlace_partBox);
  const sides = sensorBody.flatMap((p, host) => (p.freeSides > placed.filter((s) => s.host === host && s.facing === 'side').length ? [{ host, x: p.x, y: p.y, z: p.z, turn: p.turn, box: boxes[host] }] : []));
  const middle: [number, number] = [body.reduce((sum, p) => sum + p.x, 0) / body.length, body.reduce((sum, p) => sum + p.z, 0) / body.length];
  const wheel = units.find((unit) => unit.kind === 'wheels');
  const low = wheel ? wheel.y + renderRobotLocomotion_ground(wheels.made) : Math.min(...body.map((p) => p.y - p.down));
  const sideHelix = v['has.sideHelix'] === 1 && units.some((unit) => unit.kind === 'helix')
    ? renderRobotLocomotionPlace_side(c, helix.made, sides, middle, [...boxes, ...placed.map((s) => s.box), ...uprights.map((unit) => renderRobotLocomotionPlace_box(c, locomotion[unit.kind], unit))],
      [...assembled.joints.map((j) => [body[j.from], body[j.to]] as const), ...placed.map((s) => [body[s.host], s] as const), ...uprights.map((unit) => [body[unit.host], unit] as const)].map(([a, b]) => [a, b]), low) : null;

  const models = new Map<string, RenderRobotPlanModel>();
  const cube = renderRobotPart_cube();
  for (const type of renderRobotDesign_TYPES) if (!renderRobotDesign_isShaped(type) && type !== 'storage') models.set(type, { type, level: 0, shape: null, faces: cube, lights: null });
  shells.forEach(({ level, faces, hull, capacity }, i) => models.set(renderRobotStorage_key(i + 1), { type: 'storage', level, shape: null, faces, hull, capacity, lights: null }));
  for (const [key, model] of solids) models.set(key, model);
  const unlit = [...solids].filter(([, model]) => !model.lights).map(([key]) => key);
  return { ...assembled, design, models, joint, arm: renderRobotArm_design(c, v, reach), locomotion, units, sideHelix, ends, allowed, room, sensor, sensors, sensorRoom: placed.map((unit) => unit.type), unlit };
}

/** Every level's solid and lights. `from`: the solids to start from (else as the dice say). */
function renderRobotPlan_solids(c: RenderRobotDesignConfig, v: RenderVariationValues, design: RenderRobotDesignPlan, reach: number, from: ReadonlyMap<string, RenderRobotPartNumbers>): Map<string, RenderRobotPlanModel> {
  const solids = new Map<string, RenderRobotPlanModel>();
  for (const type of renderRobotDesign_SHAPED) for (const level of renderRobotDesign_levels(c, type)) {
    const key = renderRobotPlan_key(type, level);
    solids.set(key, renderRobotPlan_solid(c, v, design, reach, type, level, from.get(key)));
  }
  return solids;
}

/** A level's solid and lights; a level the design has no numbers for takes the nearest one's, with its own count of lights. */
export function renderRobotPlan_solid(c: RenderRobotDesignConfig, v: RenderVariationValues, design: RenderRobotDesignPlan, reach: number, type: RenderRobotDesignShaped, level: number, from?: RenderRobotPartNumbers): RenderRobotPlanModel {
  // Where its growth half joints may leave (renderRobotBuildHalf_growth): up, down and both sides.
  const side = (c.growth.sideAngle * Math.PI) / 180;
  const growth: RenderRobotPartVector[] = [[0, 1, 0], [0, -1, 0], [Math.sin(side), 0, Math.cos(side)], [-Math.sin(side), 0, Math.cos(side)]];
  const levels = renderRobotDesign_levels(c, type);
  const key = renderRobotPlan_key(type, Math.min(levels[levels.length - 1], Math.max(levels[0], level)));
  const asked = from ?? renderRobotDesign_solid(v, key);
  const renderRobotPlan_n = (name: string) => v[`${key}.${name}`];
  const line = { count: level, face: renderRobotPlan_n('lightFace'), kind: renderRobotPlan_n('lightKind'), angle: renderRobotPlan_n('lightAngle'), bend: renderRobotPlan_n('lightBend') };
  // The lights come first: the solid keeps its shape and grows, as little as it takes, until they fit.
  const fit = renderRobotLights_fit(asked, line, renderRobotLightsLook_make(c, v, type), design, type, reach, growth);
  const shape = fit ? { ...asked, x: asked.x * fit.scale, y: asked.y * fit.scale, z: asked.z * fit.scale } : asked;
  return { type, level, shape, faces: renderRobotPart_faces(shape), lights: fit?.lights ?? null };
}

/** One prism in the middle; two in a row; three in a row or in a triangle. The row (or triangle) at any angle. */
function renderRobotPlan_joint(v: RenderVariationValues): RenderRobotPlanJoint {
  const count = v['joint.prisms'];
  const radius = v['joint.radius'];
  const spread = v['joint.spread'];
  const turn = (v['joint.turn'] * Math.PI) / 180;
  const triangle = count === 3 && v['joint.aligned'] !== 1;
  const prisms = Array.from({ length: count }, (_, i) => {
    const angle = triangle ? turn + (i * 2 * Math.PI) / 3 : turn;
    // `spread`: between neighbors' middles.
    const out = triangle ? spread / Math.sqrt(3) : (i - (count - 1) / 2) * spread;
    return { segments: v[`joint.segments${i + 1}`], x: Math.cos(angle) * out, z: Math.sin(angle) * out };
  });
  return { radius, prisms, reach: Math.max(...prisms.map((p) => Math.hypot(p.x, p.z))) + radius };
}
