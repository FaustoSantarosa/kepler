// @file A species' motions worked out once and kept as a picture the graphics card reads (renderBiotaSkin): a row per moment, three points per bone. So hundreds of individuals move with no work per frame, each at its own moment of its own motion.
//
// The motions are renderBiotaMotion's own. Loops are closed by fading their start in from what would come after their end.
import * as THREE from 'three';
import type { RenderBiotaMotionClockName } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_FLAPS, renderBiotaMotionClock_NAMES, renderBiotaMotionClock_STEPS } from './renderBiotaMotionClock';
import { renderBiotaMotion_create, renderBiotaMotion_tempo } from './renderBiotaMotion';
import { renderBiotaPose_stretching } from './renderBiotaPose';
import type { RenderBiotaRig, RenderBiotaRigKind } from './renderBiotaRig';

/** What an individual can be seen doing. `strike`: a bite at something, without food. */
export type RenderBiotaBakeName = 'idle' | 'move' | 'eat' | 'excrete' | 'strike' | 'use';

/** One motion in the picture: its first row, how many, rows a second, and whether it goes round. */
export interface RenderBiotaBakeClip {
  first: number;
  frames: number;
  fps: number;
  loops: boolean;
}

export interface RenderBiotaBake {
  texture: THREE.DataTexture;
  clips: Partial<Record<RenderBiotaBakeName, RenderBiotaBakeClip>>;
  /** World units a second its legs (or its body) go at the pace the motion was worked out for. */
  speed: number;
  /** It keeps itself in the air or water by moving. */
  flies: boolean;
  /** Where what it excretes comes out, and which way (its own space). */
  vent: { at: THREE.Vector3; out: THREE.Vector3; r: number } | null;
}

/** Rows a second; steps and wing beats are quick. */
const FPS: Record<RenderBiotaBakeName, number> = { idle: 10, move: 24, eat: 12, excrete: 12, strike: 14, use: 12 };
/** Seconds of a clip (moving: worked out from its steps), and of the fade that closes a loop. */
const SECONDS: Record<Exclude<RenderBiotaBakeName, 'move'>, number> = { idle: 6, eat: 5.2, excrete: 5, strike: 1.9, use: 4.6 };
const FADE = 0.5;
const FROM: Record<RenderBiotaBakeName, RenderBiotaMotionClockName> = { idle: 'idle', move: 'move', eat: 'eat', excrete: 'excrete', strike: 'eat', use: 'use tool' };
const TEXELS = 3;
/** Speed of a walk in leg heights a second (renderBiotaMotionLimbs: the ground goes by under a planted foot), and of what has no legs in body sizes. */
const [WALK, GLIDE] = [1.1, 0.8];

/** `bones`: those anything drawn hangs from, in the order the shader numbers them. */
export function renderBiotaBake_make(rig: RenderBiotaRig, bones: readonly number[]): RenderBiotaBake {
  const motion = renderBiotaMotion_create({ object: new THREE.Group(), rig, box: new THREE.Box3(), apply: () => {} }, false);
  const width = bones.length * TEXELS;
  const rows: Float32Array[] = [];
  const clips: RenderBiotaBake['clips'] = {};
  const { plan } = rig;
  const tempo = renderBiotaMotion_tempo(plan.size);
  for (const name of Object.keys(FROM) as RenderBiotaBakeName[]) {
    if (!motion.names.includes(FROM[name])) continue;
    const fps = FPS[name];
    const loops = name === 'idle' || name === 'move';
    const frames = Math.round((name === 'move' ? renderBiotaBake_cycle(rig) / tempo : SECONDS[name]) * fps);
    const fade = loops ? Math.round(FADE * fps) : 0;
    motion.start(FROM[name]);
    // Whole from its first moment: the shader does the blending.
    for (const other of renderBiotaMotionClock_NAMES) motion.state.weight[other] = other === FROM[name] || other === 'idle' ? 1 : 0;
    const made: Float32Array[] = [];
    for (let i = 0; i < frames + fade; i++) {
      motion.update(i ? 1 / fps : 0);
      made.push(renderBiotaBake_row(rig, bones, name === 'strike' ? ['food', 'tool'] : name === 'use' ? [] : ['tool']));
    }
    for (let i = 0; i < fade; i++) made[i] = made[i].map((v, k) => THREE.MathUtils.lerp(made[frames + i][k], v, i / fade));
    clips[name] = { first: rows.length, frames, fps, loops };
    rows.push(...made.slice(0, frames));
  }
  const data = new Uint16Array(width * rows.length * 4);
  rows.forEach((row, y) => row.forEach((v, k) => (data[y * width * 4 + k] = THREE.DataUtils.toHalfFloat(v))));
  const texture = new THREE.DataTexture(data, width, rows.length, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.needsUpdate = true;
  const vent = rig.vents[0];
  return {
    texture, clips, flies: plan.locomotion === 'free', vent: vent ? { at: vent.at.clone(), out: vent.out.clone(), r: vent.r } : null,
    speed: tempo * (plan.locomotion === 'terrestrial' && plan.contact === 'limbs' ? WALK * renderBiotaBake_legs(rig) : (GLIDE * plan.size) / 100),
  };
}

/** Seconds (of the motions' clock) after which moving is where it began: whole steps, wing beats, waves or pulses. */
function renderBiotaBake_cycle(rig: RenderBiotaRig): number {
  const { contact, locomotion } = rig.plan;
  if (locomotion === 'terrestrial' && contact === 'limbs') return 2 / renderBiotaMotionClock_STEPS;
  if (rig.limbs.some((limb) => limb.role === 'tentacle')) return 10 / 3; // 2 pulses, 3 waves
  return rig.limbs.some((limb) => limb.role === 'wing') ? 4 / renderBiotaMotionClock_FLAPS : 2 / 0.9;
}

function renderBiotaBake_legs(rig: RenderBiotaRig): number {
  const legs = rig.limbs.filter((limb) => limb.role === 'leg').map((limb) => limb.points[0].y - limb.points[limb.points.length - 1].y);
  return Math.max(0.05, Math.min(rig.bones[0].at.y, ...legs));
}

const [matrix, pull, back] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
const NOTHING = new THREE.Vector3(1e-4, 1e-4, 1e-4);

/** The pose the rig is in: three rows of each bone's matrix (from the body at rest to where it is now), as renderBiotaBody's `apply`. `hidden`: things not seen in this motion. */
function renderBiotaBake_row(rig: RenderBiotaRig, bones: readonly number[], hidden: readonly RenderBiotaRigKind[]): Float32Array {
  const row = new Float32Array(bones.length * TEXELS * 4);
  bones.forEach((id, i) => {
    const bone = rig.bones[id];
    matrix.compose(bone.pos, bone.quat, hidden.includes(bone.kind) ? NOTHING : bone.grow);
    if (bone.stretch !== 1) matrix.multiply(renderBiotaPose_stretching(bone, pull));
    matrix.multiply(back.makeTranslation(-bone.at.x, -bone.at.y, -bone.at.z));
    for (let r = 0; r < TEXELS; r++) for (let c = 0; c < 4; c++) row[(i * TEXELS + r) * 4 + c] = matrix.elements[c * 4 + r];
  });
  return row;
}
