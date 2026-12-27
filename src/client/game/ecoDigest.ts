// @file An ecosystem in few bytes, for keyframes and saves: its step, airs and seas, its societies, what lies on the ground, and everyone alive with energy, belly, gut (ecoGut), age and sleep, each in its slot (and the game thing that stands for each), their packs and what they have learned (ecoDigestMinds). Rebuilt over the same place and species, which follow from the seed.
import type { ByteBufferWriter } from '../../shared/byteBuffer';
import { byteBuffer_done, byteBuffer_readInt, byteBuffer_readString, byteBuffer_readUint, byteBuffer_reader, byteBuffer_writeInt, byteBuffer_writeString, byteBuffer_writeUint, byteBuffer_writer } from '../../shared/byteBuffer';
import { ecoDigestMinds_read, ecoDigestMinds_write } from './ecoDigestMinds';
import type { EcoFolk } from './ecoFolk';
import { ecoFolk_guest, ecoFolk_wake } from './ecoFolk';
import { ecoGut_read, ecoGut_write } from './ecoGut';
import type { EcoMatterScore } from './ecoMatter';
import type { EcoPlace } from './ecoPlace';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_add, ecoState_blank } from './ecoState';

function ecoDigest_score(w: ByteBufferWriter, score: EcoMatterScore): void {
  const some = Array.from(score.others, (n, i) => [i, n]).filter(([, n]) => n !== 0);
  for (const n of [score.own, score.start, score.lead, some.length, ...some.flat()]) byteBuffer_writeInt(w, n);
}

/** `things`: by slot, the game thing of each individual (0 = none). */
export function ecoDigest_write(state: EcoState, things: Int32Array | null = null): Uint8Array {
  const w = byteBuffer_writer();
  byteBuffer_writeUint(w, state.step);
  byteBuffer_writeInt(w, state.gone);
  byteBuffer_writeUint(w, state.lost);
  byteBuffer_writeUint(w, state.place.chill);
  // Its societies, the native one first: the others are made again in the order they came.
  const folks = state.species.filter((s) => s.folk).map((s) => [s.id, s.folk]);
  byteBuffer_writeString(w, folks.length ? JSON.stringify(folks) : '');
  for (const zone of state.place.zones) {
    ecoDigest_score(w, zone.air);
    ecoDigest_score(w, zone.sea);
  }
  // Where nothing lies only the gap is written.
  let last = -1;
  state.ground.forEach((n, i) => {
    if (!n) return;
    byteBuffer_writeUint(w, i - last);
    byteBuffer_writeUint(w, n);
    last = i;
  });
  byteBuffer_writeUint(w, 0);
  // With its slot (as a gap): how long it lives and when it eats go by it.
  let before = -1;
  for (let slot = 0; slot < state.top; slot++) {
    if (state.kind[slot] < 0) continue;
    // Who bears other temperatures than its species writes how, over the first 256.
    byteBuffer_writeUint(w, 1 + state.kind[slot] * 2 + state.egg[slot] + state.gene[slot] * 256);
    byteBuffer_writeUint(w, slot - before);
    before = slot;
    byteBuffer_writeUint(w, state.node[slot]);
    byteBuffer_writeUint(w, state.fed[slot]);
    byteBuffer_writeUint(w, state.energy[slot]);
    byteBuffer_writeUint(w, state.step - state.born[slot]);
    byteBuffer_writeUint(w, state.asleep[slot] ? Math.max(1, state.asleep[slot] - state.step) : 0);
    byteBuffer_writeUint(w, Math.max(0, state.digests[slot] - state.step));
    byteBuffer_writeUint(w, things ? things[slot] : 0);
  }
  byteBuffer_writeUint(w, 0);
  ecoDigestMinds_write(w, state);
  ecoGut_write(w, state);
  return byteBuffer_done(w);
}

/** The same ecosystem again: `place` new (ecoPlace_make), `species` the same as when it was written. */
export function ecoDigest_read(place: EcoPlace, species: EcoSpecies[], bytes: Uint8Array): { state: EcoState; things: Int32Array } {
  const r = byteBuffer_reader(bytes);
  const state = ecoState_blank(place, species);
  const things = new Int32Array(state.kind.length);
  state.step = byteBuffer_readUint(r);
  state.gone = byteBuffer_readInt(r);
  state.lost = byteBuffer_readUint(r);
  place.chill = byteBuffer_readUint(r);
  for (const [id, folk] of JSON.parse(byteBuffer_readString(r) || '[]') as [number, EcoFolk][]) {
    if (folk.kind === 'native') ecoFolk_wake(state, id, folk);
    else ecoFolk_guest(state, folk);
  }
  for (const zone of place.zones) for (const kind of ['air', 'sea'] as const) {
    const score = zone[kind];
    score.own = byteBuffer_readInt(r);
    score.start = byteBuffer_readInt(r);
    score.lead = byteBuffer_readInt(r);
    score.others.fill(0);
    score.sum = 0;
    for (let k = byteBuffer_readInt(r); k > 0; k--) {
      const i = byteBuffer_readInt(r);
      score.others[i] = byteBuffer_readInt(r);
      score.sum += score.others[i];
    }
  }
  let at = -1;
  for (let gap = byteBuffer_readUint(r); gap > 0; gap = byteBuffer_readUint(r)) {
    at += gap;
    state.ground[at] = byteBuffer_readUint(r);
  }
  let before = -1;
  for (let what = byteBuffer_readUint(r); what > 0; what = byteBuffer_readUint(r)) {
    before += byteBuffer_readUint(r);
    state.free.push(before);
    state.top = before + 1;
    const slot = ecoState_add(state, ((what - 1) & 255) >> 1, byteBuffer_readUint(r), ((what - 1) & 1) === 1);
    state.gene[slot] = (what - 1) >> 8;
    state.fed[slot] = byteBuffer_readUint(r);
    state.energy[slot] = byteBuffer_readUint(r);
    state.born[slot] = state.step - byteBuffer_readUint(r);
    const asleep = byteBuffer_readUint(r);
    state.asleep[slot] = asleep ? state.step + asleep : 0;
    state.digests[slot] = state.step + byteBuffer_readUint(r);
    things[slot] = byteBuffer_readUint(r);
  }
  ecoDigestMinds_read(r, state);
  ecoGut_read(r, state);
  for (let slot = state.top - 1; slot >= 0; slot--) if (state.kind[slot] < 0) state.free.push(slot);
  return { state, things };
}
