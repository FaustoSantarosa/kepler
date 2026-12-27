// @file What an ecosystem's individuals have learned and who keeps together, in few bytes (part of ecoDigest): packs with their leader, prey and shared opinions, each one's own opinions, who calls for a partner and who ate whom last.
import type { ByteBufferReader, ByteBufferWriter } from '../../shared/byteBuffer';
import { byteBuffer_readInt, byteBuffer_readUint, byteBuffer_writeInt, byteBuffer_writeUint } from '../../shared/byteBuffer';
import type { EcoState } from './ecoState';

/** The entries of one row of a table of opinions that are not neutral, as gaps; 0 ends it. */
function ecoDigestMinds_row(w: ByteBufferWriter, table: Int8Array, from: number, count: number): void {
  let last = -1;
  for (let i = 0; i < count; i++) if (table[from + i]) {
    byteBuffer_writeUint(w, i - last);
    byteBuffer_writeInt(w, table[from + i]);
    last = i;
  }
  byteBuffer_writeUint(w, 0);
}

function ecoDigestMinds_readRow(r: ByteBufferReader, table: Int8Array, from: number): void {
  let at = -1;
  for (let gap = byteBuffer_readUint(r); gap > 0; gap = byteBuffer_readUint(r)) {
    at += gap;
    table[from + at] = byteBuffer_readInt(r);
  }
}

export function ecoDigestMinds_write(w: ByteBufferWriter, state: EcoState): void {
  const { packs, species } = state;
  const n = species.length;
  for (const s of species) {
    byteBuffer_writeUint(w, state.caller[s.id] + 1);
    byteBuffer_writeUint(w, state.step - state.called[s.id]);
    byteBuffer_writeUint(w, state.eater[s.id] + 1);
  }
  let last = -1;
  for (let pack = 0; pack < packs.top; pack++) if (packs.count[pack] > 0) {
    byteBuffer_writeUint(w, pack - last);
    last = pack;
    byteBuffer_writeUint(w, packs.lead[pack] + 1);
    byteBuffer_writeUint(w, packs.prey[pack] + 1);
    byteBuffer_writeUint(w, state.step - packs.preyStep[pack]);
    ecoDigestMinds_row(w, packs.opinion, pack * n, n);
  }
  byteBuffer_writeUint(w, 0);
  // Eggs have neither pack nor memory of their own, but keep what their parents thought.
  for (let slot = 0; slot < state.top; slot++) if (state.kind[slot] >= 0 && !species[state.kind[slot]].rooted) {
    byteBuffer_writeUint(w, packs.of[slot] + 1);
    ecoDigestMinds_row(w, state.opinion, slot * n, n);
  }
}

/** After everyone is back in their slots. */
export function ecoDigestMinds_read(r: ByteBufferReader, state: EcoState): void {
  const { packs, species } = state;
  const n = species.length;
  for (const s of species) {
    state.caller[s.id] = byteBuffer_readUint(r) - 1;
    state.called[s.id] = state.step - byteBuffer_readUint(r);
    state.eater[s.id] = byteBuffer_readUint(r) - 1;
  }
  let at = -1;
  for (let gap = byteBuffer_readUint(r); gap > 0; gap = byteBuffer_readUint(r)) {
    at += gap;
    packs.lead[at] = byteBuffer_readUint(r) - 1;
    packs.prey[at] = byteBuffer_readUint(r) - 1;
    packs.preyStep[at] = state.step - byteBuffer_readUint(r);
    ecoDigestMinds_readRow(r, packs.opinion, at * n);
  }
  packs.top = at + 1;
  for (let slot = 0; slot < state.top; slot++) if (state.kind[slot] >= 0 && !species[state.kind[slot]].rooted) {
    const pack = byteBuffer_readUint(r) - 1;
    packs.of[slot] = pack;
    if (pack >= 0) packs.count[pack]++;
    ecoDigestMinds_readRow(r, state.opinion, slot * n);
  }
  for (let pack = packs.top - 1; pack >= 0; pack--) if (packs.count[pack] === 0) packs.free.push(pack);
}
