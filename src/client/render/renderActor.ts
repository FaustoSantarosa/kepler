// @file The astronaut's body (capsule torso, arms, flat-footed legs, dodecahedron head) and its animations: walk, one per action.
//
// Sizes: legs end at HIP_Y; everything above sits LEG_CUT lower than the first version (shorter legs), and the head
// sinks a little more into the torso (HEAD_SINK). A caricature: big head, short legs and arms, small torso.
// Crew astronauts carry a helmet lamp (a spot light casting shadows): the main light at night (renderActor_setNight).
import * as THREE from 'three';
import { renderShapes_material, renderShapes_smooth } from './renderShapes';

/** One-shot animations, one per action (the app turns game events into these). */
export type RenderActorAction = 'punch' | 'grab' | 'drop' | 'throw' | 'eat' | 'jump' | 'land' | 'give' | 'store' | 'helmet' | 'use';

interface RenderActorRig {
  body: THREE.Group;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  /** The helmet lamp (crew only). */
  lamp: THREE.SpotLight | null;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  action: RenderActorAction | null;
  /** 0..1 through the action. */
  actionTime: number;
  walkPhase: number;
  walkAmount: number;
  last: THREE.Vector3 | null;
}

/** Seconds per action. */
const DURATION: Record<RenderActorAction, number> = {
  punch: 0.35, grab: 0.45, drop: 0.4, throw: 0.5, eat: 0.7, jump: 0.5, land: 0.3, give: 0.55, store: 0.5, helmet: 0.7, use: 0.6,
};

/** Where the helmet sits on the head (its origin is its bottom). */
export const renderActor_HELMET_RADIUS = 0.28;
const HEAD_RADIUS = 0.2;
/** How much shorter the legs are than the first version (everything above moves down by it). */
const LEG_CUT = 0.05;
/** How much deeper the head sits in the torso. */
const HEAD_SINK = 0.06;
const HEAD_Y = 1.315 - renderActor_HELMET_RADIUS - LEG_CUT - HEAD_SINK;
const SHOULDER_Y = 0.79 - LEG_CUT;
const HIP_Y = 0.32 - LEG_CUT;
/** Helmet lamp brightness at full night. */
const LAMP_INTENSITY = 45;
/** 0 day … 1 night, set by renderWorld each frame. */
let night = 0;
/** Arms tilt out this much from straight down (radians); shoulders sit inside the torso. */
const ARM_REST = 0.2;

/** A new astronaut in the player's color. Anchors for held things: userData.anchors[slot]. */
export function renderActor_build(hue: number, withLamp = true): THREE.Object3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const suit = renderShapes_material(new THREE.Color().setHSL(hue, 0.55, 0.55).getHex());
  const glove = renderShapes_material(0x3b3f46);
  const boot = renderShapes_material(0x2a2622);
  const skin = renderShapes_material(new THREE.Color().setHSL(0.07 + (hue % 0.05), 0.35, 0.62).getHex());
  const eye = renderShapes_material(0x111111);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.18, 4, 10), suit);
  torso.position.y = 0.59 - LEG_CUT;
  body.add(torso);

  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  head.add(new THREE.Mesh(renderShapes_smooth(new THREE.DodecahedronGeometry(HEAD_RADIUS)), skin));
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.02), eye);
    e.position.set(side * 0.075, 0.03, HEAD_RADIUS * 0.88);
    head.add(e);
  }
  body.add(head);
  let lamp: THREE.SpotLight | null = null;
  if (withLamp) {
    // On the helmet's front, just outside the glass, so the astronaut's own head never shadows it.
    lamp = new THREE.SpotLight(0xfff2dc, 0, 18, 0.8, 0.6, 1.2);
    lamp.position.set(0, 0.1, renderActor_HELMET_RADIUS + 0.04);
    lamp.target.position.set(0, -1.6, 3);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.camera.near = 0.1;
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.02;
    lamp.visible = false;
    head.add(lamp, lamp.target);
  }

  const renderActor_limb = (x: number, y: number, mesh: THREE.Object3D, end: THREE.Object3D): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(mesh, end);
    body.add(pivot);
    return pivot;
  };
  // Arms: a bit deeper front-to-back (Z) than wide side-to-side (X).
  const armGeometry = new THREE.CapsuleGeometry(0.065, 0.2, 3, 8).scale(0.85, 1, 1.2).translate(0, -0.17, 0);
  const gloveGeometry = new THREE.CapsuleGeometry(0.075, 0.05, 3, 8).translate(0, -0.36, 0);
  const anchors: Record<number, THREE.Object3D> = {};
  const arms = [1, -1].map((side) => {
    const g = new THREE.Mesh(gloveGeometry, glove);
    const anchor = new THREE.Object3D();
    anchor.position.set(0, -0.38, 0.08);
    g.add(anchor);
    anchors[side > 0 ? 1 : 2] = anchor; // slot 1 left hand (+X), 2 right hand
    const pivot = renderActor_limb(side * 0.19, SHOULDER_Y, new THREE.Mesh(armGeometry, suit), g);
    pivot.rotation.z = side * ARM_REST;
    return pivot;
  });
  const legGeometry = renderActor_flatCapsule(0.085, HIP_Y + 0.04).translate(0, -HIP_Y, 0);
  const bootGeometry = renderActor_flatCapsule(0.1, 0.13).translate(0, -HIP_Y, 0.025);
  const legs = [1, -1].map((side) => renderActor_limb(side * 0.11, HIP_Y, new THREE.Mesh(legGeometry, suit), new THREE.Mesh(bootGeometry, boot)));

  const helmetAnchor = new THREE.Object3D();
  helmetAnchor.position.y = -renderActor_HELMET_RADIUS;
  head.add(helmetAnchor);
  anchors[4] = helmetAnchor;
  const rig: RenderActorRig = {
    body, torso, head, lamp, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1],
    action: null, actionTime: 0, walkPhase: 0, walkAmount: 0, last: null,
  };
  root.userData.rig = rig;
  root.userData.anchors = anchors;
  return root;
}

/** How dark it is where the viewer stands (0 day … 1 night): helmet lamps follow it. */
export function renderActor_setNight(level: number): void {
  night = level;
}

/** Starts a one-shot animation (restarts it if the same one is running). */
export function renderActor_play(object: THREE.Object3D, action: RenderActorAction): void {
  const rig = object.userData.rig as RenderActorRig | undefined;
  if (!rig) return;
  rig.action = action;
  rig.actionTime = 0;
}

/** Each frame: walk cycle from how far it moved, then the running action on top. */
export function renderActor_update(object: THREE.Object3D, dt: number): void {
  const rig = object.userData.rig as RenderActorRig | undefined;
  if (!rig || dt <= 0) return;
  if (rig.lamp) {
    rig.lamp.visible = night > 0.02; // off by day: no shadow map rendered for it
    rig.lamp.intensity = night * LAMP_INTENSITY;
  }
  const moved = rig.last ? rig.last.distanceTo(object.position) : 0;
  rig.last = (rig.last ?? new THREE.Vector3()).copy(object.position);
  const speed = moved > 1 ? 0 : moved / dt; // a jump in position (respawn, teleport) is not walking
  rig.walkAmount += (Math.min(1, speed / 1.5) - rig.walkAmount) * Math.min(1, dt * 10);
  rig.walkPhase += speed * dt * 7;
  const swing = Math.sin(rig.walkPhase) * rig.walkAmount;

  // Rest pose + walk.
  rig.legL.rotation.x = swing * 0.6;
  rig.legR.rotation.x = -swing * 0.6;
  rig.armL.rotation.x = -swing * 0.45;
  rig.armR.rotation.x = swing * 0.45;
  rig.armL.rotation.z = ARM_REST;
  rig.armR.rotation.z = -ARM_REST;
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.body.rotation.set(0, 0, 0);
  rig.body.position.y = Math.abs(Math.sin(rig.walkPhase)) * 0.04 * rig.walkAmount;
  rig.body.scale.set(1, 1, 1);

  if (!rig.action) return;
  rig.actionTime += dt / DURATION[rig.action];
  if (rig.actionTime >= 1) {
    rig.action = null;
    return;
  }
  renderActor_pose(rig, rig.action, rig.actionTime);
}

/** The action's pose at t (0..1). Arms hang down; a negative X rotation swings them forward. */
function renderActor_pose(rig: RenderActorRig, action: RenderActorAction, t: number): void {
  const s = Math.sin(Math.PI * t); // 0 → 1 → 0
  switch (action) {
    case 'punch':
      rig.armR.rotation.x = -1.6 * s;
      rig.body.rotation.y = -0.35 * s;
      break;
    case 'grab':
    case 'drop': {
      const k = action === 'grab' ? 1 : 0.7;
      rig.body.rotation.x = 0.45 * s * k;
      rig.armL.rotation.x = rig.armR.rotation.x = -1.1 * s * k;
      rig.legL.rotation.x = rig.legR.rotation.x = -0.25 * s * k;
      break;
    }
    case 'throw':
      rig.armR.rotation.x = 1.6 * Math.sin(Math.PI * 2 * t) * (t < 0.5 ? 1 : 1.5);
      rig.body.rotation.y = -0.4 * Math.sin(Math.PI * 2 * t);
      break;
    case 'eat':
      rig.armR.rotation.x = -2.3 * s;
      rig.armR.rotation.z = -ARM_REST + 0.5 * s;
      rig.head.rotation.x = 0.25 * Math.sin(Math.PI * 4 * t) * s;
      break;
    case 'jump':
      rig.armL.rotation.x = rig.armR.rotation.x = -2.6 * s;
      rig.legL.rotation.x = -0.5 * s;
      rig.legR.rotation.x = 0.3 * s;
      break;
    case 'land':
      rig.body.scale.set(1 + 0.08 * s, 1 - 0.16 * s, 1 + 0.08 * s);
      rig.armL.rotation.z = ARM_REST + 0.5 * s;
      rig.armR.rotation.z = -ARM_REST - 0.5 * s;
      break;
    case 'give':
      rig.armL.rotation.x = rig.armR.rotation.x = -1.4 * s;
      rig.body.rotation.x = 0.15 * s;
      break;
    case 'store':
      rig.armR.rotation.x = 2.2 * s;
      rig.armR.rotation.z = -ARM_REST - 0.4 * s;
      rig.head.rotation.y = -0.4 * s;
      break;
    case 'helmet':
      rig.armL.rotation.x = rig.armR.rotation.x = -2.7 * s;
      rig.armL.rotation.z = ARM_REST - 0.35 * s;
      rig.armR.rotation.z = -ARM_REST + 0.35 * s;
      rig.head.rotation.x = -0.15 * s;
      break;
    case 'use':
      rig.armL.rotation.x = -0.9 * s + 0.2 * Math.sin(Math.PI * 6 * t) * s;
      rig.armR.rotation.x = -0.9 * s - 0.2 * Math.sin(Math.PI * 6 * t) * s;
      rig.head.rotation.x = 0.3 * s;
      break;
  }
}

/** A capsule with a flat bottom (feet stand flat): origin at the flat end, rounded top at `height`. */
function renderActor_flatCapsule(radius: number, height: number): THREE.BufferGeometry {
  const points = [new THREE.Vector2(0, 0), new THREE.Vector2(radius, 0)];
  const straight = Math.max(0, height - radius);
  points.push(new THREE.Vector2(radius, straight));
  for (let i = 1; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * radius, straight + Math.sin(a) * radius));
  }
  return new THREE.LatheGeometry(points, 8);
}
