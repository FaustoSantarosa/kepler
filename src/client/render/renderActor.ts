// @file The astronaut's body (capsule torso, arms, flat-footed legs, dodecahedron head) and its animations: walk, one per action.
//
// Sizes: a caricature. The helmet's top stays at HELMET_TOP (the astronaut's height); the helmet and head are big and
// everything below them (torso, arms, gloves, legs, boots) is the first version shrunk by BODY_SCALE. Gloves are as
// thick as the arms. L held crouches (renderActor_update's crouch): the push-off before a jump, or the duck.
// Crew astronauts carry a chest lamp (renderActorLamp, a spot light casting shadows): the main light at night (renderActor_setNight)
// and always on, day or night, for an astronaut that last stood on a cave's ground (userData.caveLamp),
// and its ground bounce (renderActorBounce, fainter, from in front: the astronaut's shadow falls behind it; can be off).
import { crewColors_hue } from '../../shared/crewColors';
import * as THREE from 'three';
import { renderActorBounce_build, renderActorBounce_update } from './renderActorBounce';
import { renderActorLamp_build, renderActorLamp_update } from './renderActorLamp';
import { renderActorAir_amount, renderActorAir_update } from './renderActorAir';
import { renderActorTurn_update } from './renderActorTurn';
import type { RenderActorPoseRig } from './renderActorPose';
import {
  renderActorPose_action, renderActorPose_apply, renderActorPose_BODY_SCALE as BODY_SCALE, renderActorPose_crouch, renderActorPose_duration,
  renderActorPose_HIP_Y as HIP_Y, renderActorPose_motion, renderActorPose_rest,
} from './renderActorPose';
import { renderActorIdle_update } from './renderActorIdle';
import { renderActorShape_clip, renderActorShape_flatCapsule, renderActorShape_hexPrism, renderActorShape_pieces, renderActorShape_split } from './renderActorShape';
import { renderModel_colorMaterial, renderModel_data, renderModel_pose, renderModel_smooth } from './renderModel';
import { renderModelPaint_paint } from './renderModelPaint';

/** One-shot animations, one per action (the app turns game events into these). */
export type RenderActorAction = 'punch' | 'grab' | 'drop' | 'throw' | 'eat' | 'jump' | 'land' | 'give' | 'store' | 'helmet' | 'use' | 'bump' | 'leap' | 'climb' | 'flop' | 'load' | 'swing' | 'exchange';


/** Where the helmet sits on the head (its origin is its bottom). */
export const renderActor_HELMET_RADIUS = 0.34;
const HEAD_RADIUS = 0.24;
/** The plane between leg and boot: its height above the ground under the leg's axis (× BODY_SCALE), and its rise per
 * unit forward (the heel side lower). */
const BOOT_CUT_Y = 0.075;
const BOOT_CUT_SLOPE = 0.4;
/** Half the width of the torso's light middle band (× BODY_SCALE; the torso's radius is 0.2). */
const TORSO_BAND = 0.1;
/** The wrist, down the arm from the shoulder (× BODY_SCALE): where the hand hangs from. */
const WRIST = 0.3;
/** How far each eye's side point reaches past its flat top and bottom edges. */
const EYE_POINT = 0.004;
/** How far the worn helmet sits above the head's centre. */
const HELMET_LIFT = 0.03;
/** 0 day … 1 night, set by renderWorld each frame. */
let night = 0;

/** A new astronaut in the player's color. Anchors for held things: userData.anchors[slot]. */
export function renderActor_build(hue: number, withLamp = true): THREE.Object3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Colors, rest pose (places) and face colors come from renderModels.config.json ("astronaut"); shapes from here.
  // Limbs in two tones, split by a vertical plane along each limb: the inner side of arms and the outer side of legs
  // and hands darker; boot soles darker than the boots. The torso in three upright bands, the side ones darker.
  const model = renderModel_data().astronaut;
  const renderActor_color = (name: string) => renderModel_colorMaterial(model?.colors[name], hue);
  // Each mesh's color groups (one per piece the code cuts it into) are in the data (`base`), so they can be renamed;
  // the names given here are only the fallback.
  const renderActor_mesh = (geometry: THREE.BufferGeometry, fallback: string[], path: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry);
    renderModelPaint_paint(mesh, model?.base?.[path] ?? fallback, model?.faces[path], renderActor_color, model?.triangles?.[path]);
    mesh.userData.edit = { model: 'astronaut', path };
    return mesh;
  };
  const S = BODY_SCALE;
  // Top at 0.83 * S; the bottom reaches below the hips so the legs' tops sit hidden inside.
  const band = TORSO_BAND * S;
  const torsoGeometry = renderActorShape_pieces(new THREE.CapsuleGeometry(0.2 * S, 0.25 * S, 4, 10), [
    [new THREE.Plane(new THREE.Vector3(1, 0, 0), -band)],
    [new THREE.Plane(new THREE.Vector3(1, 0, 0), band), new THREE.Plane(new THREE.Vector3(-1, 0, 0), band)],
    [new THREE.Plane(new THREE.Vector3(-1, 0, 0), -band)],
  ]);
  const torso = renderActor_mesh(torsoGeometry, ['suitInner', 'suit', 'suitInner'], 'torso');
  body.add(torso);

  const head = new THREE.Group();
  head.add(renderActor_mesh(renderActor_headGeometry(), ['skin', 'facePink'], 'head/face'));
  const eyes = [-1, 1].map((side) => {
    // A hexagonal prism: flat top and bottom edges 0.04 wide, 0.066 apart, a small point on each side (0.048 wide in
    // all), so the eye reads a little rounder than a box. Pieces: sides and back, then the front (dark). Placed on the
    // front pentagon (its plane is at 0.795 × the radius), half sunk in, inside its outline.
    const e = renderActor_mesh(renderActorShape_hexPrism(0.02, 0.033, EYE_POINT, 0.024), ['eyeSide', 'eye'], side > 0 ? 'head/eyeL' : 'head/eyeR');
    head.add(e);
    return e;
  });
  body.add(head);
  // The chest medallion carries the lamp (crew only) and its glowing disc; placed by the rest pose ("medallion").
  const { medallion, lamp } = renderActorLamp_build(renderActor_mesh, renderActor_color, withLamp);
  torso.add(medallion);
  // The lamp's ground bounce (renderActorBounce, a separate feature that can be off): in the root's frame, not the torso's.
  const bounce = (withLamp ? renderActorBounce_build() : null) ?? undefined;
  if (bounce) root.add(bounce, bounce.target);

  const renderActor_limb = (mesh: THREE.Object3D, end: THREE.Object3D): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.add(mesh, end);
    body.add(pivot);
    return pivot;
  };
  // Arms: thick, a bit deeper front-to-back (Z) than side-to-side (X). Gloves: the same section as the arms.
  const armGeometry = new THREE.CapsuleGeometry(0.065, 0.2, 3, 8).translate(0, -0.17, 0).scale(1.15 * S, S, 1.4 * S).toNonIndexed();
  // Hands hang from the wrist (inside both sleeve end and glove) and turn and scale with their arm; the hand anchor
  // (held things) carries all of it.
  const gloveGeometry = new THREE.CapsuleGeometry(0.065, 0.05, 3, 8).translate(0, -0.36 + WRIST, 0).scale(1.15 * S, S, 1.4 * S).toNonIndexed();
  // Group 0 is the side away from the body (outer), group 1 the side towards it.
  const renderActor_outward = (side: number) => new THREE.Plane(new THREE.Vector3(side, 0, 0), 0);
  const anchors: Record<number, THREE.Object3D> = {};
  const hands: THREE.Group[] = [];
  const arms = [1, -1].map((side) => {
    const arm = side > 0 ? 'armL' : 'armR';
    const hand = new THREE.Group();
    hands.push(hand);
    hand.add(renderActor_mesh(renderActorShape_split(gloveGeometry, renderActor_outward(side)), ['gloveOuter', 'glove'], `${arm}/hand/glove`));
    const anchor = new THREE.Object3D();
    anchor.position.set(0, (-0.38 + WRIST) * S, 0.08 * S);
    hand.add(anchor);
    anchors[side > 0 ? 1 : 2] = anchor; // slot 1 left hand (+X), 2 right hand
    const pivot = renderActor_limb(renderActor_mesh(renderActorShape_split(armGeometry, renderActor_outward(side)), ['suit', 'suitInner'], `${arm}/sleeve`), hand);
    pivot.userData.hand = hand;
    return pivot;
  });
  // Leg and boot (a flat capsule each, the boot pushed forward) cut apart by one diagonal plane, low at the heel and
  // high at the toe: the leg keeps what is above it, the boot what is below, each closed by a flat cap on the plane.
  const cut = new THREE.Plane().setFromNormalAndCoplanarPoint(
    new THREE.Vector3(0, 1, -BOOT_CUT_SLOPE).normalize(), new THREE.Vector3(0, BOOT_CUT_Y * S - HIP_Y, 0));
  const legGeometry = renderActorShape_clip(renderActorShape_flatCapsule(0.085 * S, HIP_Y + 0.04 * S).translate(0, -HIP_Y, 0), cut);
  const bootGeometry = renderActorShape_clip(renderActorShape_flatCapsule(0.1 * S, 0.13 * S).translate(0, -HIP_Y, 0.025 * S), cut.clone().negate());
  // The sole: the boot's straight part below its dome (0.03 high).
  const soleGeometry = renderActorShape_split(bootGeometry, new THREE.Plane(new THREE.Vector3(0, 1, 0), HIP_Y - 0.03 * S));
  const legs = [1, -1].map((side) => {
    const leg = side > 0 ? 'legL' : 'legR';
    return renderActor_limb(renderActor_mesh(renderActorShape_split(legGeometry, renderActor_outward(side)), ['suitInner', 'suit'], `${leg}/leg`),
      renderActor_mesh(soleGeometry.clone(), ['boot', 'sole'], `${leg}/boot`));
  });

  const helmetAnchor = new THREE.Object3D();
  // A little above the head's centre: the glass sits higher on the head.
  helmetAnchor.position.y = -renderActor_HELMET_RADIUS + HELMET_LIFT;
  head.add(helmetAnchor);
  anchors[4] = helmetAnchor;
  const nodes: Record<string, THREE.Object3D> = {
    body, torso, medallion, head, eyeR: eyes[0], eyeL: eyes[1], armL: arms[0], armR: arms[1], handL: hands[0], handR: hands[1], legL: legs[0], legR: legs[1],
  };
  const rig: RenderActorPoseRig = {
    nodes, body, torso, head, lamp, medallion, bounce, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1],
    action: null, actionTime: 0, actionAngle: 0, walkPhase: 0, walkAmount: 0, crouch: 0, last: null,
  };
  root.userData.rig = rig;
  root.userData.anchors = anchors;
  renderActor_name(rig);
  renderModel_pose('astronaut', nodes);
  return root;
}

/**
 * The head: a dodecahedron turned so one pentagon faces the front (+z), its symmetry axis vertical (two pairs of
 * vertices at the same height, one vertex at the bottom like a chin). Group 0 is the rest, group 1 that front face.
 */
function renderActor_headGeometry(): THREE.BufferGeometry {
  const raw = new THREE.DodecahedronGeometry(HEAD_RADIUS);
  // Three's dodecahedron has a face centred on (0, φ, 1): turning about x by atan(φ) brings it to +z.
  raw.rotateX(Math.atan((1 + Math.sqrt(5)) / 2));
  const geometry = renderModel_smooth(raw);
  const index = geometry.getIndex() as THREE.BufferAttribute;
  const pos = geometry.getAttribute('position');
  const rest: number[] = [];
  const front: number[] = [];
  const v = new THREE.Vector3();
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    // Every vertex of the front face is well forward; no vertex of another face reaches as far on all three.
    const isFront = tri.every((i) => v.fromBufferAttribute(pos, i).z > HEAD_RADIUS * 0.7);
    (isFront ? front : rest).push(...tri);
  }
  geometry.setIndex([...rest, ...front]);
  geometry.clearGroups();
  geometry.addGroup(0, rest.length, 0);
  geometry.addGroup(rest.length, front.length, 1);
  return geometry;
}

/** Names the volumes and marks the parts the labs can hide (hover text, part toggles). */
function renderActor_name(rig: RenderActorPoseRig): void {
  const parts: [THREE.Object3D | null, string, string[]][] = [
    [rig.torso, 'torso', []], [rig.head, 'head', ['face', 'eyeR', 'eyeL']], [rig.medallion ?? null, 'medallion', ['body', 'disc']],
    [rig.armL, 'armL', ['sleeve', 'hand']], [rig.armR, 'armR', ['sleeve', 'hand']],
    [rig.legL, 'legL', ['leg', 'boot']], [rig.legR, 'legR', ['leg', 'boot']],
  ];
  for (const [part, name, children] of parts) {
    if (!part) continue;
    part.name = name;
    part.userData.part = true;
    children.forEach((child, i) => {
      if (part.children[i]) part.children[i].name = child;
    });
  }
}

/** The one-shot actions, in the data's order (model lab). */
export const renderActor_ACTIONS = Object.keys(renderActorPose_motion().actions) as RenderActorAction[];

/** How long an action lasts (seconds). */
export function renderActor_duration(action: RenderActorAction): number {
  return renderActorPose_duration(action);
}

/** Suit hue (0..1): a player's from their id; another human's from their group (colony ochre, other crews violet /
 * magenta, a newly landed crew teal). */
export function renderActor_hue(playerId: string, team: number, color = ''): number {
  if (color) return crewColors_hue(color); // the crew: by seat
  if (!playerId) return [0.1, 0.1, 0.75, 0.88, 0.62, 0.47][team] ?? 0.1;
  let h = 0;
  for (let i = 0; i < playerId.length; i++) h = (h * 31 + playerId.charCodeAt(i)) >>> 0;
  return (h % 360) / 360;
}

/** How dark it is where the viewer stands now (0 day … 1 night; the HUD swaps its colors by it). */
export function renderActor_night(): number {
  return night;
}

/** How dark it is where the viewer stands (0 day … 1 night): chest lamps follow it. */
export function renderActor_setNight(level: number): void {
  night = level;
}

/** Starts a one-shot animation (restarts it if the same one is running). `seconds`: played in that time instead of its own. */
export function renderActor_play(object: THREE.Object3D, action: RenderActorAction, angle = 0, seconds?: number): void {
  const rig = object.userData.rig as RenderActorPoseRig | undefined;
  if (!rig) return;
  rig.action = action;
  rig.actionTime = 0;
  rig.actionAngle = angle;
  rig.actionSeconds = seconds;
}

/** Each frame: walk cycle from how far it moved, the crouch (0 standing … 1 ducked), then the running action on top. */
export function renderActor_update(object: THREE.Object3D, dt: number, crouch = 0): void {
  const rig = object.userData.rig as RenderActorPoseRig | undefined;
  if (!rig || dt <= 0) return;
  renderActor_pose(rig, object, dt, crouch);
}


function renderActor_pose(rig: RenderActorPoseRig, object: THREE.Object3D, dt: number, crouch: number): void {
  const dark = object.userData.caveLamp ? 1 : night; // in a cave the lamp is on, day or night
  renderActorLamp_update(rig.medallion, dark, !!object.userData.hurt);
  renderActorBounce_update(rig.bounce, object, rig.medallion, dark, !!object.userData.hurt);
  const motion = renderActorPose_motion();
  const moved = rig.last ? rig.last.distanceTo(object.position) : 0;
  rig.last = (rig.last ?? new THREE.Vector3()).copy(object.position);
  const speed = moved > 1 ? 0 : moved / dt; // a jump in position (respawn, teleport) is not walking
  const ground = 1 - renderActorAir_amount(rig); // in the air the legs stop walking
  rig.walkAmount += (Math.min(1, speed / (motion.walk.fullSpeed ?? 1.5)) * ground - rig.walkAmount) * Math.min(1, dt * 10);
  rig.walkPhase += speed * dt * (motion.walk.rate ?? 7) * ground;
  // Going down eases in; springing back up (the jump's push-off) is fast.
  rig.crouch += (crouch - rig.crouch) * Math.min(1, dt * (crouch > rig.crouch ? (motion.crouch.down ?? 14) : (motion.crouch.up ?? 30)));
  renderActor_layers(rig, rig.walkPhase, rig.walkAmount, rig.crouch);
  renderActorTurn_update(rig, object, dt, (1 - rig.walkAmount) * ground);
  renderActorIdle_update(rig, object, dt, (1 - rig.walkAmount) * ground);
  renderActorAir_update(rig, object, dt); // off the ground: lean toward the movement, limbs trail
  renderActor_lie(rig, object, dt);
  if (!rig.action) return;
  rig.actionTime += dt / (rig.actionSeconds ?? renderActorPose_duration(rig.action));
  if (rig.actionTime >= 1) {
    rig.action = null;
    return;
  }
  renderActorPose_action(rig, rig.action, rig.actionTime, rig.actionAngle);
}

/** Placeholder for sleeping: falls onto its back and lies there, and gets up again (radians and world units at full). */
function renderActor_lie(rig: RenderActorPoseRig, object: THREE.Object3D, dt: number): void {
  const lie = (object.userData.lie ?? 0) + ((object.userData.asleep ? 1 : 0) - (object.userData.lie ?? 0)) * Math.min(1, dt * 4);
  object.userData.lie = lie < 0.001 ? 0 : lie;
  rig.body.rotation.x -= (Math.PI / 2) * lie;
  rig.body.position.y += 0.2 * lie;
}

/** Rest pose, then the walk (legs and arms swing, each arm against its leg; the body bobs, rolls, leans), then the crouch. */
function renderActor_layers(rig: RenderActorPoseRig, phase: number, amount: number, crouch: number): void {
  const motion = renderActorPose_motion();
  const input = { t: 0, phase, amount, crouch, angle: 0 };
  renderActorPose_rest(rig);
  if (amount > 0.001) renderActorPose_apply(rig, motion.walk, input, false);
  if (crouch > 0.005) renderActorPose_crouch(rig, input);
}

/** A still frame for the model lab: walk at a phase and amount, a crouch, an action at t (0..1) aimed at angle. */
export function renderActor_preview(object: THREE.Object3D, frame: { phase: number; amount: number; crouch: number; action: string; t: number; angle: number }): void {
  const rig = object.userData.rig as RenderActorPoseRig | undefined;
  if (!rig) return;
  renderActor_layers(rig, frame.phase, frame.amount, frame.crouch);
  if (frame.action === 'turn' || frame.action === 'idle' || frame.action === 'dizzy') renderActorPose_apply(rig, renderActorPose_motion()[frame.action], { t: 0, phase: frame.phase, amount: 1, crouch: 0, angle: frame.angle }, false);
  else if (frame.action) renderActorPose_action(rig, frame.action, frame.t, frame.angle);
}

/** A capsule with a flat bottom (feet stand flat): origin at the flat end, rounded top at `height`. */
