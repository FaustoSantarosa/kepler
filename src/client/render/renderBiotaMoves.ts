// @file Which of its species' motions (renderBiotaBake) each individual shows: what its deeds ask for, one after the other (eats, then gives birth), else moving as fast as it goes, else idle; flyers beat their wings while they are up.
import type * as THREE from 'three';
import type { RenderBiotaBake, RenderBiotaBakeName } from './renderBiotaBake';
import { renderBiotaLeft_add } from './renderBiotaLeft';
import type { RenderBiotaSkinPose } from './renderBiotaSkin';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderSpeciesPlan_bake } from './renderSpeciesPlan';

/** What the game says one did. */
export type RenderBiotaMovesDeed = 'eat' | 'strike' | 'excrete' | 'birth' | 'use';
export const renderBiotaMoves_DEEDS: readonly string[] = ['eat', 'strike', 'excrete', 'birth', 'use'] satisfies RenderBiotaMovesDeed[];

/** The motion of a deed and how fast it is played (a meal fits in the two steps, 4 s, one stays for it). */
const SHOWS: Record<RenderBiotaMovesDeed, [RenderBiotaBakeName, number]> = { eat: ['eat', 1.3], strike: ['strike', 1.8], excrete: ['excrete', 1.25], birth: ['excrete', 1.25], use: ['use', 1.15] };
/** Deeds waiting at most: older news is not worth showing. */
const WAITING = 2;
/** World units a second from which it moves, and under which it stands. */
const [GOES, STANDS] = [0.12, 0.04];
/** Slowest and fastest its legs or wings go against the motion's own pace; what stays up in the air or water; asleep. */
const [SLOW, FAST, HOVERS, SLEEPS] = [0.5, 2.6, 0.6, 0.3];
/** Seconds of the excreting motion until something comes out (renderBiotaWaste). */
const OPENS = 1.45;

export interface RenderBiotaMoves {
  bake: RenderBiotaBake;
  plan: RenderBiotaSpinePlan;
  pose: RenderBiotaSkinPose;
  clip: RenderBiotaBakeName;
  rate: number;
  /** The clock at which a deed's motion is over (0: none). */
  until: number;
  waiting: RenderBiotaMovesDeed[];
}

/** For a new individual; `id` sets where in its breath it is, so a herd is not in step. Kept on its object for renderBatches. */
export function renderBiotaMoves_create(object: THREE.Object3D, plan: RenderBiotaSpinePlan, size: number, id: number, clock: number): RenderBiotaMoves {
  const { bake } = renderSpeciesPlan_bake(plan, size);
  const pose: RenderBiotaSkinPose = { now: [0, 0, 0, 1], before: [0, 0, 0, 1], since: clock, dirty: true };
  object.userData.biotaPose = pose;
  const moves: RenderBiotaMoves = { bake, plan, pose, clip: 'idle', rate: 0, until: 0, waiting: [] };
  renderBiotaMoves_play(moves, 'idle', 1, clock - ((id * 7919) % 6000) / 1000);
  pose.since = clock - 1;
  return moves;
}

export function renderBiotaMoves_deed(moves: RenderBiotaMoves, deed: RenderBiotaMovesDeed): void {
  if (moves.waiting.length < WAITING && moves.waiting.at(-1) !== deed) moves.waiting.push(deed);
}

/** Each frame. `speed`: world units a second it is drawn going at. */
export function renderBiotaMoves_step(moves: RenderBiotaMoves, object: THREE.Object3D, speed: number, asleep: boolean, clock: number): void {
  const goes = speed > (moves.clip === 'move' ? STANDS : GOES);
  if (moves.until) {
    // Whoever has to go goes; a bite is over soon enough.
    if (clock < moves.until && (!goes || moves.clip === 'strike')) return;
    moves.until = 0;
  }
  // It leaves its droppings standing: the end of its last hop is waited for.
  const waits = goes && moves.waiting.length === 1 && moves.waiting[0] === 'excrete';
  const deed = asleep || waits ? undefined : moves.waiting.shift();
  if (asleep) moves.waiting.length = 0;
  if (deed) {
    const [name, rate] = SHOWS[deed];
    const clip = moves.bake.clips[name];
    if (clip && (!goes || name === 'strike')) {
      renderBiotaMoves_play(moves, name, rate, clock);
      moves.until = clock + clip.frames / clip.fps / rate;
      if (deed === 'excrete') renderBiotaLeft_add(object, moves.bake, moves.plan.waste, clock + OPENS / rate);
      return;
    }
  }
  const up = moves.bake.flies && !asleep;
  const [name, rate]: [RenderBiotaBakeName, number] = (goes || up) && moves.bake.clips.move
    ? ['move', Math.min(FAST, Math.max(goes ? SLOW : 0, up ? HOVERS : 0, speed / moves.bake.speed))]
    : ['idle', asleep ? SLEEPS : 1];
  // Small changes of pace are not worth telling the graphics card.
  if (name !== moves.clip || Math.abs(rate - moves.rate) > 0.2 * moves.rate) renderBiotaMoves_play(moves, name, rate, clock);
}

/** Dead: it stays as it stands. */
export function renderBiotaMoves_rest({ bake, pose }: RenderBiotaMoves, clock: number): void {
  pose.before = pose.now;
  pose.now = [bake.clips.idle?.first ?? 0, -1, clock, 0];
  [pose.since, pose.dirty] = [clock, true];
}

/** Shows a motion from `start` on; the same one at another pace goes on where it is. */
function renderBiotaMoves_play(moves: RenderBiotaMoves, name: RenderBiotaBakeName, rate: number, start: number): void {
  const clip = moves.bake.clips[name];
  if (!clip) return;
  const { pose } = moves;
  const rows = clip.fps * rate;
  if (name === moves.clip && clip.loops && moves.rate) pose.now = [clip.first, clip.frames, start - ((start - pose.now[2]) * pose.now[3]) / rows, rows];
  else {
    pose.before = pose.now;
    pose.now = [clip.first, clip.loops ? clip.frames : -clip.frames, start, rows];
    pose.since = start;
  }
  [moves.clip, moves.rate, pose.dirty] = [name, rate, true];
}
