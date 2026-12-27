// @file A big rock breaking into smaller ones: it flashes white and shrinks away while its pieces pop up white in its place and get their colors back, all in a quarter of a second. Looks only: the game has already swapped them.
//
// Known from the things alone: a big rock gone and new rocks in its cell. White is a plain white copy of the rock's
// shape over it, more or less see-through: batches share their materials, and a copy compiles nothing in the flight.
import * as THREE from 'three';
import { renderBatches_shape } from './renderBatches';
import type { RenderPopOutThing } from './renderPopOut';

/** Seconds from the hit: all white (the pieces appear); the big one gone and the pieces full size; their colors start to come back; done. */
const TIMES = { white: 0.06, swapped: 0.15, fade: 0.11, done: 0.25 };
/** It starts this far in: the frame of the hit already shows it. */
const AHEAD = 0.016;
/** The big rock's size when all white, and the pieces' when they appear (1 = full). */
const SIZES = { white: 0.88, piece: 0.4 };
/** Seconds in which the big rock's end and its pieces must meet (they may come apart to guests). */
const TOGETHER = 0.1;
/** Not drawn yet: too small to see (at 0 its matrix could not be turned round). */
const UNSEEN = 1e-3;
/** White copies at once; rocks past that break without white. */
const MOST = 24;
/** Which rocks break, and into what. */
const [BIG, PIECES] = [['menhir', 'boulder'], ['boulder', 'rock']];

type RenderRockBreakThing = RenderPopOutThing & { thing: { cell: number; layer: number; material?: string } };
interface RenderRockBreakOne {
  big: RenderRockBreakThing;
  pieces: RenderRockBreakThing[];
  /** When its end was seen; from then on when its pieces were too. */
  since: number;
}

let known: Map<number, RenderRockBreakThing> | null = null;
let gone: RenderRockBreakOne[] = [];
let breaking: RenderRockBreakOne[] = [];
let came: { piece: RenderRockBreakThing; at: number }[] = [];
let lastList: unknown = null;
let whites: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
let used = 0;

/** A CB was entered. The white copies are always in the scene, so renderWarm compiles them behind the loading screen. */
export function renderRockBreak_init(parent: THREE.Object3D): void {
  if (whites.length === 0) {
    const nothing = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    whites = Array.from({ length: MOST }, () => {
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
      const mesh = new THREE.Mesh(nothing, material);
      mesh.name = 'rock break';
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      return mesh;
    });
  }
  parent.add(...whites);
  renderRockBreak_clear();
}

function renderRockBreak_clear(): void {
  [known, gone, breaking, came, lastList] = [null, [], [], [], null];
  for (const mesh of whites) mesh.visible = false;
}

/**
 * Each frame, once things are placed: sizes and whitens what is breaking. Returns the big rocks still to draw with the
 * others. `list`: the things as last given (looked through only when new); `biota`: rocks are drawn (not from space).
 */
export function renderRockBreak_step(entries: ReadonlyMap<number, RenderRockBreakThing>, list: unknown, clock: number, biota: boolean): readonly RenderPopOutThing[] {
  if (!biota) {
    if (known) renderRockBreak_clear();
    return [];
  }
  if (list !== lastList) renderRockBreak_look(entries, clock);
  lastList = list;
  used = 0;
  breaking = breaking.filter((one) => renderRockBreak_draw(one, entries, clock - one.since));
  while (used < whites.length && whites[used].visible) whites[used++].visible = false;
  return [...gone, ...breaking].map(({ big }) => big);
}

/** Which big rocks ended, which rocks are new, and which of them belong together. */
function renderRockBreak_look(entries: ReadonlyMap<number, RenderRockBreakThing>, clock: number): void {
  const now = new Map<number, RenderRockBreakThing>();
  for (const [id, entry] of entries) if (entry.instanced && (BIG.includes(entry.thing.typeKey) || PIECES.includes(entry.thing.typeKey))) now.set(id, entry);
  if (known) {
    for (const [id, big] of known) if (!entries.has(id) && BIG.includes(big.thing.typeKey)) gone.push({ big, pieces: [], since: clock });
    for (const [id, piece] of now) if (!known.has(id)) came.push({ piece, at: clock });
  }
  known = now;
  gone = gone.filter((one) => {
    const { cell, layer } = one.big.thing;
    one.pieces = came.filter(({ piece: { thing } }) => thing.cell === cell && thing.layer === layer && PIECES.includes(thing.typeKey)).map(({ piece }) => piece);
    if (one.pieces.length === 0) return clock - one.since < TOGETHER;
    breaking.push({ ...one, since: clock - AHEAD });
    return false;
  });
  came = came.filter(({ at }) => clock - at < TOGETHER);
}

/** False when it is over. */
function renderRockBreak_draw({ big, pieces }: RenderRockBreakOne, entries: ReadonlyMap<number, RenderRockBreakThing>, age: number): boolean {
  const { smoothstep, lerp, clamp } = THREE.MathUtils;
  const swap = clamp((age - TIMES.white) / (TIMES.swapped - TIMES.white), 0, 1);
  const whitening = clamp(age / TIMES.white, 0, 1);
  big.object.scale.setScalar(Math.max(UNSEEN, lerp(1, SIZES.white, whitening) * (1 - swap * swap)));
  big.dirty = true;
  if (swap < 1) renderRockBreak_whiten(big, whitening);
  for (const piece of pieces) {
    if (entries.get(piece.thing.id) !== piece) continue; // already picked up or broken
    piece.object.scale.setScalar(whitening < 1 ? UNSEEN : lerp(SIZES.piece, 1, 1 - (1 - swap) ** 2));
    piece.dirty = true;
    if (whitening >= 1) renderRockBreak_whiten(piece, 1 - smoothstep(age, TIMES.fade, TIMES.done));
  }
  return age < TIMES.done;
}

function renderRockBreak_whiten({ object, typeKey }: RenderRockBreakThing, white: number): void {
  if (white <= 0) return;
  object.updateMatrix();
  for (const part of renderBatches_shape(typeKey)) {
    if (used >= whites.length || (part.material as THREE.Material).transparent) continue; // halos stay as they are
    const mesh = whites[used++];
    mesh.geometry = part.geometry;
    mesh.material.opacity = white;
    mesh.matrix.multiplyMatrices(object.matrix, part.matrix);
    mesh.matrixWorldNeedsUpdate = true;
    mesh.visible = true;
  }
}
