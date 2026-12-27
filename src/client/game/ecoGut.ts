// @file What an animal of an ecosystem ate and cannot use, on its way out: it comes out some time after the meal, each species with its own delay (`passes`), when the animal has a quiet moment. Until then it is part of it: whoever eats it eats that too, and it lies there if it dies.
import type { ByteBufferReader, ByteBufferWriter } from '../../shared/byteBuffer';
import { byteBuffer_atEnd, byteBuffer_readUint, byteBuffer_writeUint } from '../../shared/byteBuffer';
import { ecoDeed_DONE, ecoDeed_done } from './ecoDeed';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_GUT as UNIT, ecoState_drop } from './ecoState';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';

/** Steps from eating to excreting of a species, from its own seed (so that nothing else about the species depends on it). */
export function ecoGut_passes(seed: number): number {
  const [least, most] = ecoRules_CONFIG.animal.passing;
  return gameRandom_range(least, most, seed, 0, 0, gameRandom_PURPOSE.ecology);
}

/** A unit it cannot use goes in. */
export function ecoGut_hold(state: EcoState, slot: number, s: EcoSpecies, ingredient: number): void {
  state.gut[slot].push((state.step + s.passes) * UNIT + ingredient);
}

/** The ingredients in a gut, in the order they were eaten. */
export function ecoGut_units(state: EcoState, slot: number): number[] {
  return state.gut[slot].map((unit) => unit % UNIT);
}

/** Lets out what is due; whether there was any. */
export function ecoGut_leave(state: EcoState, slot: number, s: EcoSpecies): boolean {
  const gut = state.gut[slot];
  const ecoGut_due = (unit: number): boolean => Math.trunc(unit / UNIT) <= state.step;
  if (!gut.some(ecoGut_due)) return false;
  state.gut[slot] = gut.filter((unit) => !ecoGut_due(unit));
  for (const unit of gut) if (ecoGut_due(unit)) ecoState_drop(state, state.node[slot], unit % UNIT, s);
  ecoDeed_done(state, slot, ecoDeed_DONE.left);
  return true;
}

/** At the end of a digest: only the guts with something in them. */
export function ecoGut_write(w: ByteBufferWriter, state: EcoState): void {
  let before = -1;
  for (let slot = 0; slot < state.top; slot++) {
    const gut = state.gut[slot];
    if (state.kind[slot] < 0 || gut.length === 0) continue;
    byteBuffer_writeUint(w, slot - before);
    before = slot;
    byteBuffer_writeUint(w, gut.length);
    for (const unit of gut) {
      byteBuffer_writeUint(w, Math.max(0, Math.trunc(unit / UNIT) - state.step));
      byteBuffer_writeUint(w, unit % UNIT);
    }
  }
  byteBuffer_writeUint(w, 0);
}

/** After everyone is back in their slots. Digests from before there were guts end here: all empty. */
export function ecoGut_read(r: ByteBufferReader, state: EcoState): void {
  if (byteBuffer_atEnd(r)) return;
  let slot = -1;
  for (let gap = byteBuffer_readUint(r); gap > 0; gap = byteBuffer_readUint(r)) {
    slot += gap;
    for (let k = byteBuffer_readUint(r); k > 0; k--) {
      const due = state.step + byteBuffer_readUint(r);
      state.gut[slot].push(due * UNIT + byteBuffer_readUint(r));
    }
  }
}
