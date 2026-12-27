// @file The astronaut's motion from data (renderActorMotion.config.json): walk, crouch and one animation per action, each a list of formula channels.
//
// A channel moves one property of one body part: amount × curve × direction factors. Rotations are in degrees.
// Each frame every part starts from its rest pose (renderModel_pose); the walk and the crouch add to it; an action
// sets the properties it touches (rest + its channels), as a pose taking over. The data is live: the model lab edits it.
import * as THREE from 'three';
import motion from './renderActorMotion.config.json';

/** Torso, arms and legs: this size of the first version (shapes; places are in renderModels.config.json). */
export const renderActorPose_BODY_SCALE = 0.85;
export const renderActorPose_HIP_Y = 0.27 * renderActorPose_BODY_SCALE;

/** One property of one part over time. */
export interface RenderActorPoseChannel {
  /** body, torso, head, armL, armR, legL, legR, handL, handR, eyeL, eyeR. */
  part: string;
  /** position.x … rotation.z (degrees) … scale.z. */
  prop: string;
  /** A key of renderActorPose_CURVES. */
  curve: string;
  amount: number;
  /** Waves and shakes: how many full waves. */
  cycles?: number;
  /** Times this in the second half (t ≥ 0.5). */
  late?: number;
  /** Actions: the part of its time (0..1) the curve runs through; before it the curve is at its start, after it at its end. */
  from?: number;
  to?: number;
  /** Direction factors (renderActorPose_FACTORS): what the action points at. */
  by?: string[];
  /** Replaces what the walk and crouch did to this property (rest + channels); else adds. */
  set?: boolean;
}

export interface RenderActorPoseAnimation {
  channels: RenderActorPoseChannel[];
  /** Actions: seconds. */
  duration?: number;
  /** Walk: swing phase per unit walked; speed (units/s) that gives the full swing. */
  rate?: number;
  fullSpeed?: number;
  /** Crouch: how far the body drops when fully down (legs shorten, feet stay); ease rates going down and up. */
  drop?: number;
  down?: number;
  up?: number;
}

export interface RenderActorPoseMotion {
  walk: RenderActorPoseAnimation;
  /** Turning on the spot (renderActorTurn): the walk's curves; rate per radian, fullSpeed in radians/s. */
  turn: RenderActorPoseAnimation;
  crouch: RenderActorPoseAnimation;
  /** Standing still, and with nothing to breathe (renderActorIdle); rate = phase per second. */
  idle: RenderActorPoseAnimation;
  dizzy: RenderActorPoseAnimation;
  actions: Record<string, RenderActorPoseAnimation>;
}

/** Where a curve is read: t 0..1 through an action, the walk's phase and amount, the crouch 0..1, the action's direction. */
export interface RenderActorPoseInput {
  t: number;
  phase: number;
  amount: number;
  crouch: number;
  /** Radians from the facing, + = left. */
  angle: number;
}

export interface RenderActorPoseRig {
  /** Every movable part by name (body included). */
  nodes: Record<string, THREE.Object3D>;
  body: THREE.Group;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  /** The chest lamp (crew only), and the medallion carrying it (renderActorLamp). */
  lamp: THREE.SpotLight | null;
  medallion?: THREE.Object3D;
  /** The lamp's ground bounce light (crew only, when that feature is on; renderActorBounce). */
  bounce?: THREE.SpotLight;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  action: string | null;
  /** 0..1 through the action. */
  actionTime: number;
  /** Direction of the action from the facing (radians, + = left; local +z forward, +x left). */
  actionAngle: number;
  /** How long this one lasts (seconds); undefined = as its data says. */
  actionSeconds?: number;
  walkPhase: number;
  walkAmount: number;
  /** Drawn crouch 0..1, eased toward the game's. */
  crouch: number;
  last: THREE.Vector3 | null;
}

type RenderActorPoseCurve = { label: string; use: 'action' | 'walk' | 'crouch'; f: (x: RenderActorPoseInput, cycles: number) => number };

/** The curves a channel can follow (label for the lab; `use`: which animations it belongs to). */
export const renderActorPose_CURVES: Record<string, RenderActorPoseCurve> = {
  hump: { label: 'hump 0→1→0', use: 'action', f: (x) => Math.sin(Math.PI * x.t) },
  wave: { label: 'wave 0→1→−1→0', use: 'action', f: (x, n) => Math.sin(2 * Math.PI * n * x.t) },
  shake: { label: 'shake (waves in a hump)', use: 'action', f: (x, n) => Math.sin(2 * Math.PI * n * x.t) * Math.sin(Math.PI * x.t) },
  rise: { label: 'rise 0→1', use: 'action', f: (x) => x.t },
  ease: { label: 'ease 0→1 (soft)', use: 'action', f: (x) => x.t * x.t * (3 - 2 * x.t) },
  fall: { label: 'fall 1→0', use: 'action', f: (x) => 1 - x.t },
  hold: { label: 'hold 1 (eased in and out)', use: 'action', f: (x) => Math.min(1, x.t * 8, (1 - x.t) * 8) },
  swing: { label: 'swing (step to step)', use: 'walk', f: (x) => Math.sin(x.phase) * x.amount },
  sway: { label: 'sway (side to side)', use: 'walk', f: (x) => Math.cos(x.phase) * x.amount },
  pass: { label: 'pass (up as legs pass)', use: 'walk', f: (x) => Math.abs(Math.cos(x.phase)) * x.amount },
  walk: { label: 'walking amount', use: 'walk', f: (x) => x.amount },
  drift: { label: 'drift (slow wave, any length)', use: 'walk', f: (x, n) => Math.sin(x.phase * n) * x.amount },
  glance: { label: 'glance (now and then to a side)', use: 'walk', f: (x, n) => Math.sin(x.phase * n) ** 5 * x.amount },
  crouch: { label: 'crouch amount', use: 'crouch', f: (x) => x.crouch },
};

/** Direction factors for actions aimed somewhere (a bump): 1 when pointing that way. */
export const renderActorPose_FACTORS: Record<string, (angle: number) => number> = {
  fwd: (a) => Math.cos(a),
  side: (a) => Math.sin(a),
  ahead: (a) => Math.max(0, Math.cos(a)),
  behind: (a) => Math.max(0, -Math.cos(a)),
  left: (a) => Math.max(0, Math.sin(a)),
  right: (a) => Math.max(0, -Math.sin(a)),
  /** The direction itself, in radians. */
  turn: (a) => a,
  /** Behind is shorter: the camera may sit close behind (renderCamera). */
  shortBack: (a) => 1 - 0.35 * Math.max(0, -Math.cos(a)),
};

/** The channel properties. */
export const renderActorPose_PROPS = ['rotation.x', 'rotation.y', 'rotation.z', 'position.x', 'position.y', 'position.z', 'scale.x', 'scale.y', 'scale.z'];

const data = motion as unknown as RenderActorPoseMotion;

/** The live motion data (the lab edits it in place). */
export function renderActorPose_motion(): RenderActorPoseMotion {
  return data;
}

/** A channel's value (degrees for rotations) at an input. */
export function renderActorPose_value(channel: RenderActorPoseChannel, input: RenderActorPoseInput): number {
  const [from, to] = [channel.from ?? 0, channel.to ?? 1];
  const x = from === 0 && to === 1 ? input : { ...input, t: Math.min(1, Math.max(0, (input.t - from) / Math.max(1e-3, to - from))) };
  const curve = renderActorPose_CURVES[channel.curve];
  if (!curve) return 0;
  let v = channel.amount * curve.f(x, channel.cycles ?? 1);
  if (channel.late !== undefined && x.t >= 0.5) v *= channel.late;
  for (const factor of channel.by ?? []) v *= renderActorPose_FACTORS[factor]?.(x.angle) ?? 1;
  return v;
}

/** Every part back to its rest pose. */
export function renderActorPose_rest(rig: RenderActorPoseRig): void {
  for (const node of Object.values(rig.nodes)) {
    const rest = node.userData.rest as { position: THREE.Vector3; rotation: THREE.Euler; scale: THREE.Vector3 } | undefined;
    if (!rest) continue;
    node.position.copy(rest.position);
    node.rotation.copy(rest.rotation);
    node.scale.copy(rest.scale);
  }
}

/** Adds (or, for `set` channels and actions, sets) an animation's channels at an input. */
export function renderActorPose_apply(rig: RenderActorPoseRig, animation: RenderActorPoseAnimation, x: RenderActorPoseInput, setAll: boolean): void {
  for (const channel of animation.channels) {
    if (!(setAll || channel.set)) continue;
    const node = rig.nodes[channel.part];
    const rest = node?.userData.rest as Record<string, THREE.Vector3 | THREE.Euler> | undefined;
    const [kind, axis] = channel.prop.split('.') as ['position' | 'rotation' | 'scale', 'x' | 'y' | 'z'];
    if (node && rest?.[kind]) node[kind][axis] = rest[kind][axis];
  }
  for (const channel of animation.channels) {
    const node = rig.nodes[channel.part];
    if (!node) continue;
    const [kind, axis] = channel.prop.split('.') as ['position' | 'rotation' | 'scale', 'x' | 'y' | 'z'];
    if (!node[kind]) continue;
    const v = renderActorPose_value(channel, x);
    node[kind][axis] += kind === 'rotation' ? THREE.MathUtils.degToRad(v) : v;
  }
}

/** Crouch c (0..1): the body drops (legs shorten under it, feet stay down), then the crouch channels. */
export function renderActorPose_crouch(rig: RenderActorPoseRig, x: RenderActorPoseInput): void {
  const drop = (data.crouch.drop ?? 0) * x.crouch;
  rig.body.position.y -= drop;
  for (const leg of [rig.legL, rig.legR]) {
    const hip = (leg.userData.rest?.position as THREE.Vector3 | undefined)?.y ?? renderActorPose_HIP_Y;
    leg.scale.y *= Math.max(0.05, (hip - drop) / hip);
  }
  renderActorPose_apply(rig, data.crouch, x, false);
}

/** An action's pose at t (0..1), aimed at `angle`. */
export function renderActorPose_action(rig: RenderActorPoseRig, action: string, t: number, angle: number): void {
  const animation = data.actions[action];
  if (animation) renderActorPose_apply(rig, animation, { t, phase: 0, amount: 0, crouch: 0, angle }, true);
}

/** An action's length in seconds. */
export function renderActorPose_duration(action: string): number {
  return Math.max(0.05, data.actions[action]?.duration ?? 0.5);
}
