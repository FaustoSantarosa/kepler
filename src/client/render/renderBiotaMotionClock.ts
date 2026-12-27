// @file What a complex biota's motions share: their names and seconds, the state of one frame, the beat of steps and wings, easing, the blows of a tool, and when each hand grabs and throws.
import type { Vector3 } from 'three';
import { MathUtils } from 'three';
import type { RenderBiotaFall } from './renderBiotaFall';

/** Motions, and the seconds one round of each takes. */
export const renderBiotaMotionClock_SECONDS = { idle: 6, turn: 4.4, move: 4, eat: 5.2, excrete: 5, grab: 4.6, 'use tool': 4.6, throw: 4.2 };
export type RenderBiotaMotionClockName = keyof typeof renderBiotaMotionClock_SECONDS;
export const renderBiotaMotionClock_NAMES = Object.keys(renderBiotaMotionClock_SECONDS) as RenderBiotaMotionClockName[];

/** A thing for one hand: held, or on its own (falling, lying). */
export interface RenderBiotaMotionClockThing {
  hand: number;
  held: boolean;
  /** Done its part of this round (grabbed, thrown). */
  done: boolean;
  /** How far into the hand it is, and how much the arm carries it (0..1). */
  grip: number;
  carry: number;
  /** Size it is drawn at (0..1). */
  shown: number;
  fall: RenderBiotaFall;
  /** Where it was grabbed. */
  from: Vector3;
  /** Where it lies when put out for grabbing, and where it is thrown: within sensor range. */
  spot: Vector3;
}

/** The bite it goes for: which mouth, and where it is (within sensor range). */
export interface RenderBiotaMotionClockFood {
  mouth: number;
  at: Vector3;
}

/** What one frame knows: `clock` runs for ever, `weight` is how much of each motion shows, `since` the time in it. */
export interface RenderBiotaMotionClockFrame {
  clock: number;
  weight: Record<RenderBiotaMotionClockName, number>;
  since: Record<RenderBiotaMotionClockName, number>;
  things: RenderBiotaMotionClockThing[];
  food: RenderBiotaMotionClockFood;
  /** Turning: how fast (-1..1) and how far. */
  spin: number;
  yaw: number;
  /** Squatting (while it excretes) and rising (while it flies), 0..1. */
  squat: number;
  rise: number;
}

/** Steps (of one leg) and wing beats in a second, at a human's size. */
export const renderBiotaMotionClock_STEPS = 1.1;
export const renderBiotaMotionClock_FLAPS = 1.9;

/** 0 before `from`, 1 after `to`, smooth in between. */
export function renderBiotaMotionClock_ease(t: number, from: number, to: number): number {
  return MathUtils.smoothstep(t, from, to);
}

/** Four blows, the hands taking turns: -1 = the tool is up, 1 = it is down on the work. Without a hand: whichever strikes. */
export function renderBiotaMotionClock_blow(t: number, hand = 0, hands = 1): number {
  const s = t - 0.4;
  if (s < 0 || s >= 4 || Math.floor(s) % hands !== hand) return 0;
  const u = s % 1;
  if (u < 0.5) return -renderBiotaMotionClock_ease(u, 0, 0.45);
  if (u < 0.62) return -1 + 2 * ((u - 0.5) / 0.12) ** 2;
  return 1 - renderBiotaMotionClock_ease(u, 0.72, 1);
}

/** Grabbing, one hand after the other: when it starts, has the thing, and how far out it is (0..1). */
export function renderBiotaMotionClock_grab(t: number, hand: number): { out: number; has: boolean } {
  const s = t - 0.4 - 0.55 * hand;
  return { out: renderBiotaMotionClock_ease(s, 0, 0.8) * (1 - renderBiotaMotionClock_ease(s, 1.05, 1.85)), has: s >= 0.9 };
}

/** Throwing, one hand after the other: arm back (0..1), arm forward (0..1), and whether it is out of the hand. */
export function renderBiotaMotionClock_throw(t: number, hand: number): { back: number; ahead: number; gone: boolean } {
  const s = t - 0.3 - 0.75 * hand;
  const fling = MathUtils.clamp((s - 0.5) / 0.16, 0, 1) ** 2;
  return { back: renderBiotaMotionClock_ease(s, 0, 0.42) * (1 - fling), ahead: fling * (1 - renderBiotaMotionClock_ease(s, 0.85, 1.3)), gone: s >= 0.62 };
}
