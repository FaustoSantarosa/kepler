// @file What every individual of an ecosystem did in its last step, for whoever shows it (the game's things, the lab): the act it chose, what came of it, and the node it was busy with. Nothing in the simulation reads it. Also which acts each level of intelligence is allowed.
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoState } from './ecoState';

/** The acts one chooses among (ecoMind), rooted life's own, and sleep. Append only: the game writes their number down (lifeMind_ACTION.nature). */
export const ecoDeed_ACTS = ['rest', 'wander', 'flee', 'stand', 'comfort', 'eat', 'join', 'breed', 'court', 'answer', 'ashore', 'nest', 'friend', 'pack', 'kin', 'hibernate', 'swim', 'grow'] as const;
export type EcoDeedAct = (typeof ecoDeed_ACTS)[number];

/**
 * What came of a step, as bits (events carry them: append only): got something to eat, a hunt failed, was hit, had
 * children, gave food to a hungry one, left what it cannot use, worked its fields or machines (peoples), was the other parent.
 */
export const ecoDeed_DONE = { ate: 1, missed: 2, hurt: 4, bred: 8, gave: 16, left: 32, worked: 64, wooed: 128 } as const;

const NUMBER = Object.fromEntries(ecoDeed_ACTS.map((name, i) => [name, i])) as Record<EcoDeedAct, number>;

export function ecoDeed_act(state: EcoState, slot: number, act: EcoDeedAct): void {
  state.act[slot] = NUMBER[act];
}

/** Something came of it; `node`: where, if it was busy with a place (it looks there). */
export function ecoDeed_done(state: EcoState, slot: number, what: number, node = -1): void {
  state.done[slot] |= what;
  if (node >= 0) state.aim[slot] = node;
}

/** A new step: nothing done yet. */
export function ecoDeed_clear(state: EcoState): void {
  state.done.fill(0, 0, state.top);
  state.aim.fill(-1, 0, state.top);
}

/** Whether a level of intelligence (1 … 3) may do something (ecoRules `allow`; what is not in the table is free to all). */
export function ecoDeed_allowed(what: string, level: number): boolean {
  const row = (ecoRules_CONFIG.allow as Record<string, number[] | undefined>)[what];
  return !row || row[level - 1] !== 0;
}
