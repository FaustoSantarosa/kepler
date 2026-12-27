// @file What came before the flight and the ecosystems now, as text and bytes for keyframes and saves.
import { byteBuffer_done, byteBuffer_readBytes, byteBuffer_readUint, byteBuffer_reader, byteBuffer_writeBytes, byteBuffer_writeUint, byteBuffer_writer } from '../../shared/byteBuffer';
import { ecoMatter_LIST, ecoMatter_NONE, ecoMatter_of } from './ecoMatter';
import type { GameNature } from './gameNature';
import { gameNature_digests, gameNature_new } from './gameNature';
import type { GamePast } from './gamePast';
import type { WorldBodyGameAir } from './worldBodyGame';

export function gameNatureWrite_past(past: GamePast | null): string {
  return past ? JSON.stringify(past) : '';
}

let read: { text: string; past: GamePast | null } = { text: '', past: null };

/** The same text gives the same object: the history is rolled again from it only once. */
export function gameNatureWrite_readPast(text: string): GamePast | null {
  if (read.text !== text) read = { text, past: text ? (JSON.parse(text) as GamePast) : null };
  return read.past;
}

/** Never empty. */
export function gameNatureWrite_bytes(nature: GameNature): Uint8Array {
  const w = byteBuffer_writer();
  byteBuffer_writeUint(w, nature.airs.size);
  for (const [body, air] of nature.airs) for (const n of [body, air === 'none' ? ecoMatter_NONE : ecoMatter_of(air)]) byteBuffer_writeUint(w, n);
  byteBuffer_writeUint(w, nature.told.size);
  for (const pair of nature.told) for (const n of pair) byteBuffer_writeUint(w, n);
  const digests = gameNature_digests(nature);
  byteBuffer_writeUint(w, digests.size);
  for (const [body, digest] of digests) {
    byteBuffer_writeUint(w, body);
    byteBuffer_writeBytes(w, digest);
  }
  return byteBuffer_done(w);
}

export function gameNatureWrite_read(bytes: Uint8Array): GameNature {
  const r = byteBuffer_reader(bytes);
  const airs = new Map<number, WorldBodyGameAir>();
  for (let n = byteBuffer_readUint(r); n > 0; n--) {
    const body = byteBuffer_readUint(r);
    const what = byteBuffer_readUint(r);
    airs.set(body, what === ecoMatter_NONE ? 'none' : (ecoMatter_LIST[what] as WorldBodyGameAir));
  }
  const told: [number, number][] = [];
  for (let n = byteBuffer_readUint(r); n > 0; n--) told.push([byteBuffer_readUint(r), byteBuffer_readUint(r)]);
  const digests = new Map<number, Uint8Array>();
  for (let n = byteBuffer_readUint(r); n > 0; n--) {
    const body = byteBuffer_readUint(r);
    digests.set(body, byteBuffer_readBytes(r));
  }
  const nature = gameNature_new(digests, airs);
  for (const [teller, line] of told) nature.told.set(teller, line);
  return nature;
}
