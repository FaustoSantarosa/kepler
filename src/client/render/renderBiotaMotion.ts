// @file How a complex biota moves (LIFE.md §18): idle, turn, move, eat, excrete, and for what uses tools grab, use, throw. This file has the clock, what blends into what, and the body, head, tail, sensors and openings; limbs are in renderBiotaMotionLimbs and …Hands, eating in …Eat, its cubes in …Things.
//
// Motions are worked out from what the body is, never authored: any creature the dice make can do them. Each frame every
// motion adds its turns to the skeleton at rest, by its weight, so they fade into each other. Bulges run down the spine
// from mouth to anus while it eats, and on to the anus when it excretes. Small creatures move quicker.
import * as THREE from 'three';
import type { RenderBiotaBody } from './renderBiotaBody';
import type { RenderBiotaMotionClockFrame, RenderBiotaMotionClockName } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_ease, renderBiotaMotionClock_FLAPS, renderBiotaMotionClock_NAMES, renderBiotaMotionClock_SECONDS, renderBiotaMotionClock_STEPS } from './renderBiotaMotionClock';
import { renderBiotaMotionEat_body, renderBiotaMotionEat_bulge, renderBiotaMotionEat_place, renderBiotaMotionEat_start } from './renderBiotaMotionEat';
import { renderBiotaMotionHands_body } from './renderBiotaMotionHands';
import { renderBiotaMotionLimbs_aim, renderBiotaMotionLimbs_turns } from './renderBiotaMotionLimbs';
import { renderBiotaMotionThings_act, renderBiotaMotionThings_create, renderBiotaMotionThings_place, renderBiotaMotionThings_start } from './renderBiotaMotionThings';
import { renderBiotaPose_reset, renderBiotaPose_solve } from './renderBiotaPose';
import type { RenderBiotaRig, RenderBiotaRigBone } from './renderBiotaRig';
import type { RenderBiotaWaste } from './renderBiotaWaste';
import { renderBiotaWaste_create, renderBiotaWaste_update } from './renderBiotaWaste';

/** Seconds to blend from one motion to the next. */
const BLEND = 0.35;
/** How far it turns (radians) before turning back. */
const TURN = 1.3;
const TAU = Math.PI * 2;
/** What only life with tools does. */
const TOOLS: string[] = ['grab', 'use tool', 'throw'];

export interface RenderBiotaMotion {
  names: RenderBiotaMotionClockName[];
  /** Starts one ('' = none: it goes still); returns how long a round is, in seconds. */
  start: (name: string) => number;
  /** Holds its things whatever it does; false = lets go of them (they fall) unless it works with them. */
  hold: (on: boolean) => void;
  /** The frame's state (tests read it). */
  state: RenderBiotaMotionClockFrame;
  update: (dt: number) => void;
}

/** How much quicker small creatures move than one of a human's size. */
export const renderBiotaMotion_tempo = (size: number): number => Math.max(0.7, Math.min(1.5, (100 / size) ** 0.35));

/** `leaves`: what it excretes is drawn too. */
export function renderBiotaMotion_create(body: RenderBiotaBody, leaves = true): RenderBiotaMotion {
  const { rig } = body;
  const names = renderBiotaMotionClock_NAMES.filter((name) => (name === 'move' ? rig.plan.locomotion !== 'rooted' : TOOLS.includes(name) ? rig.hands.length > 0 : name === 'eat' ? rig.mouths.length > 0 : name === 'excrete' ? rig.vents.length > 0 : true));
  const renderBiotaMotion_zero = (): Record<RenderBiotaMotionClockName, number> => ({ idle: 0, turn: 0, move: 0, eat: 0, excrete: 0, grab: 0, 'use tool': 0, throw: 0 });
  const m: RenderBiotaMotionClockFrame = { clock: 0, weight: renderBiotaMotion_zero(), since: renderBiotaMotion_zero(), things: renderBiotaMotionThings_create(rig), food: { mouth: 0, at: new THREE.Vector3() }, spin: 0, yaw: 0, squat: 0, rise: 0 };
  const tempo = renderBiotaMotion_tempo(rig.plan.size);
  const bow = renderBiotaMotion_bow(rig);
  let current = '';
  const legs = renderBiotaMotion_legs(rig);
  let holds = false;
  let waste: RenderBiotaWaste | null = null;
  return {
    names,
    state: m,
    start: (name) => {
      current = names.includes(name as RenderBiotaMotionClockName) ? name : '';
      if (current) m.since[current as RenderBiotaMotionClockName] = 0;
      if (current === 'eat') renderBiotaMotionEat_start(rig, m);
      if (current === 'excrete' && leaves) waste ??= renderBiotaWaste_create(body);
      renderBiotaMotionThings_start(rig, m, current as RenderBiotaMotionClockName | '', holds);
      return current ? renderBiotaMotionClock_SECONDS[current as RenderBiotaMotionClockName] : 0;
    },
    hold: (on) => {
      holds = on;
      if (!TOOLS.includes(current)) renderBiotaMotionThings_start(rig, m, '', holds);
    },
    update: (dt) => {
      m.clock += dt * tempo;
      for (const name of renderBiotaMotionClock_NAMES) {
        // It breathes and looks around whatever it does.
        const wanted = current && (name === current || name === 'idle') ? 1 : 0;
        m.weight[name] += Math.max(-dt / BLEND, Math.min(dt / BLEND, wanted - m.weight[name]));
        m.since[name] += dt;
      }
      renderBiotaMotionThings_act(m, current, dt);
      renderBiotaPose_reset(rig);
      renderBiotaMotion_turning(rig, m);
      renderBiotaMotion_idle(rig, m);
      renderBiotaMotion_move(rig, m);
      renderBiotaMotionEat_body(rig, m, bow, legs);
      renderBiotaMotion_excrete(rig, m);
      renderBiotaMotionHands_body(rig, m);
      renderBiotaMotionLimbs_turns(rig, m);
      renderBiotaPose_solve(rig, renderBiotaMotionLimbs_aim(rig, m));
      renderBiotaMotionThings_place(rig, m, dt);
      renderBiotaMotionEat_place(rig, m);
      body.apply();
      if (waste) renderBiotaWaste_update(waste, m.since.excrete, m.weight.excrete, dt);
    },
  };
}

/** How far it can lower its head to eat before it is in the ground (radians). */
function renderBiotaMotion_bow(rig: RenderBiotaRig): number {
  const heads = rig.bones.filter((b) => b.kind === 'mouth');
  if (!heads.length || rig.plan.locomotion === 'rooted') return 0;
  const free = rig.bones[0].at.y;
  // Only a neck of several links folds past straight down.
  const most = rig.plan.values['neck.links'] >= 2 ? 2.4 : 1.2;
  for (const angle of [2.4, 2.1, 1.8, 1.5, 1.2, 0.95, 0.7, 0.5, 0.35, 0.2]) {
    if (angle > most) continue;
    renderBiotaPose_reset(rig);
    for (const bone of rig.bones) if (bone.way < 0) bone.turn.addScaledVector(bone.s, angle * bone.share);
    renderBiotaPose_solve(rig);
    // Neither its mouths nor what it has on its head (antlers) go into the ground.
    const low = rig.limbs.some((limb) => {
      const last = rig.bones[limb.bones[limb.bones.length - 1]];
      return limb.role !== 'leg' && limb.place < rig.bones[0].place && limb.points[limb.points.length - 1].clone().sub(last.at).applyQuaternion(last.quat).add(last.pos).y < 0;
    });
    if (!low && heads.every((h) => h.pos.y > 0.12 * free)) return angle;
  }
  return 0;
}

/** Height of its shortest leg: how far its body can go up and down. */
function renderBiotaMotion_legs(rig: RenderBiotaRig): number {
  return Math.min(rig.bones[0].at.y, ...rig.limbs.filter((limb) => limb.role === 'leg').map((limb) => limb.points[0].y - limb.points[limb.points.length - 1].y));
}

function renderBiotaMotion_scale(bone: RenderBiotaRigBone, by: number): void {
  bone.grow.multiplyScalar(by);
}

function renderBiotaMotion_turning(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const t = m.since.turn;
  const w = m.weight.turn;
  m.yaw = TURN * (renderBiotaMotionClock_ease(t, 0.1, 1.7) - renderBiotaMotionClock_ease(t, 2.4, 4)) * w;
  const renderBiotaMotion_bump = (from: number, to: number): number => (t > from && t < to ? Math.sin((Math.PI * (t - from)) / (to - from)) : 0);
  m.spin = (renderBiotaMotion_bump(0.1, 1.7) - renderBiotaMotion_bump(2.4, 4)) * w;
  if (rig.plan.locomotion === 'rooted') {
    // Its foot stays: it twists along its whole stem.
    for (const bone of rig.bones) if (bone.kind === 'spine') bone.turn.y += m.yaw * bone.share;
    return;
  }
  rig.yaw = m.yaw;
  // The head looks where it goes, the tail comes after, and what flies leans in.
  for (const bone of rig.bones) if (bone.way) bone.turn.y += -bone.way * 0.55 * m.spin * bone.share;
  if (rig.plan.contact === 'nothing') rig.bones[0].turn.z -= 0.35 * m.spin;
}

function renderBiotaMotion_idle(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const w = m.weight.idle;
  if (w === 0) return;
  const t = m.clock;
  const rooted = rig.plan.locomotion === 'rooted';
  // A look to one side, a rest, a look to the other.
  const look = Math.sin(t * 0.7) ** 3 * 0.4 * (1 - 0.7 * Math.max(m.weight.move, m.weight.eat, ...m.things.map((thing) => thing.carry), m.weight.grab));
  const blink = (t + 1) % 3.4 < 0.13 ? 0.12 : 1;
  const twitch = Math.max(0, Math.sin(t * 0.9)) ** 12 * Math.sin(t * 22);
  if (rig.plan.contact === 'nothing') rig.bones[0].shift.y += Math.sin(t * 1.5) * 0.012 * rig.plan.size * 0.01 * w;
  for (const bone of rig.bones) {
    const p = bone.phase * TAU;
    if (bone.kind === 'spine') {
      if (bone.place > 0 && bone.place <= 1) renderBiotaMotion_scale(bone, 1 + 0.025 * Math.sin(t * 1.9 + p) * w);
      if (rooted) {
        // Wind: all of the stem leans, its top the most.
        bone.turn.z += Math.sin(t * 0.9 + p) * 0.09 * bone.share * w;
        bone.turn.x += Math.sin(t * 0.65 + p + 1) * 0.06 * bone.share * w;
      } else if (bone.way < 0) bone.turn.y += (look + (p ? Math.sin(t * 0.8 + p * 2) * 0.12 : 0)) * bone.share * w;
      else if (bone.place > 1) bone.turn.y += Math.sin(t * 2.2 - bone.place * 3 + p) * 0.7 * bone.share * w;
    } else if (bone.kind === 'eye') bone.grow.y *= 1 + (blink - 1) * w;
    else if (bone.kind === 'ear') bone.turn.addScaledVector(bone.f, twitch * 0.25 * w).addScaledVector(bone.s, Math.sin(t * 0.8) * 0.08 * w);
    else if (bone.kind === 'feeler') bone.turn.addScaledVector(bone.s, Math.sin(t * 2.1 - bone.link * 0.9 + bone.at.x * 9) * 0.13 * w).addScaledVector(bone.f, Math.sin(t * 1.4 - bone.link + bone.at.x * 5) * 0.09 * w);
  }
}

/** The body's part of moving: a bounce on legs, a wave down the spine of what crawls or swims, a lift for what flies off its legs. */
function renderBiotaMotion_move(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const w = m.weight.move;
  const root = rig.bones[0];
  const { contact, locomotion } = rig.plan;
  m.rise = locomotion === 'free' && contact !== 'nothing' ? w : 0;
  const wings = rig.limbs.some((limb) => limb.role === 'wing' && limb.place <= 1);
  const tentacles = rig.limbs.some((limb) => limb.role === 'tentacle');
  if (w === 0) return;
  const t = m.clock;
  if (locomotion === 'terrestrial' && contact === 'limbs') {
    const high = renderBiotaMotion_legs(rig);
    root.shift.y -= (0.03 + 0.025 * Math.cos(t * TAU * 2 * renderBiotaMotionClock_STEPS)) * high * w;
    root.turn.z += Math.sin(t * TAU * renderBiotaMotionClock_STEPS) * 0.035 * w;
    for (const bone of rig.bones) if (bone.way < 0) bone.turn.addScaledVector(bone.s, Math.cos(t * TAU * 2 * renderBiotaMotionClock_STEPS + 0.6) * 0.09 * bone.share * w);
    return;
  }
  if (contact !== 'nothing' && locomotion === 'free') root.shift.y += root.at.y * 0.6 * w;
  if (wings) root.shift.y -= Math.sin(t * TAU * renderBiotaMotionClock_FLAPS) * 0.05 * root.at.y * w;
  if (tentacles) root.shift.addScaledVector(root.f, Math.sin(t * TAU * 0.6 + 0.8) * 0.05 * rig.plan.size * 0.01 * w);
  // Flukes across the body beat up and down (dolphin), anything else sideways (snake, fish).
  const upright = rig.limbs.some((limb) => limb.role === 'wing' && limb.place > 1 && limb.side !== 0);
  const crawls = locomotion === 'terrestrial';
  const reach = crawls ? 0.65 : wings && !upright ? 0.1 : 0.35;
  const renderBiotaMotion_wave = (bone: RenderBiotaRigBone): number => Math.sin(t * TAU * 0.9 - bone.place * 6.5 + bone.phase * TAU) * reach * (0.3 + 0.7 * Math.min(1, bone.place)) * w;
  for (const bone of rig.bones) {
    if (bone.kind !== 'spine') continue;
    const parent = rig.bones[bone.parent];
    const turn = renderBiotaMotion_wave(bone) - (parent ? renderBiotaMotion_wave(parent) : 0);
    if (upright) bone.turn.addScaledVector(bone.s, turn);
    else bone.turn.y += turn;
  }
}

/** The body's part of excreting; what comes out is renderBiotaWaste. */
function renderBiotaMotion_excrete(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const t = m.since.excrete;
  const w = m.weight.excrete;
  m.squat = renderBiotaMotionClock_ease(t, 0, 0.8) * (1 - renderBiotaMotionClock_ease(t, 3, 3.7)) * w;
  if (w === 0 || t > renderBiotaMotionClock_SECONDS.excrete + 1) return;
  const root = rig.bones[0];
  const { contact, locomotion } = rig.plan;
  const strain = Math.sin(t * 45) * 0.012 * (t > 0.7 && t < 2.6 ? 1 : 0) * w;
  if (locomotion !== 'rooted') {
    root.turn.addScaledVector(root.s, -0.14 * m.squat);
    if (contact === 'limbs') root.shift.y -= renderBiotaMotion_legs(rig) * 0.12 * m.squat;
  }
  root.turn.z += strain;
  for (const bone of rig.bones) {
    if (bone.place > 1 && bone.kind === 'spine') bone.turn.addScaledVector(bone.s, (1.1 / rig.plan.values['tail.links']) * m.squat);
    if (bone.kind === 'vent') renderBiotaMotion_scale(bone, 1 + 1.1 * renderBiotaMotionClock_ease(t, 0.9, 1.4) * (1 - renderBiotaMotionClock_ease(t, 2.7, 3.1)) * w);
  }
  renderBiotaMotionEat_bulge(rig, 0.35 + 0.65 * renderBiotaMotionClock_ease(t, 0.1, 1.4), 0.3 * w * (1 - renderBiotaMotionClock_ease(t, 1.4, 1.7)));
}
