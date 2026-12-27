// @file The bodies of the dead: one that dies of anything but being eaten falls over where it was, lies there for a minute and wastes away. The same instanced body as when it was alive, at rest. Looks only: the thing is gone.
import * as THREE from 'three';
import type { RenderBiotaMoves } from './renderBiotaMoves';
import { renderBiotaMoves_rest } from './renderBiotaMoves';
import type { RenderPopOutThing } from './renderPopOut';

/** Seconds a body lies there, and those it takes to waste away at the end; most at once (the oldest go first). */
const [LIES, WASTES, MOST] = [60, 12, 60];
/** Seconds until news of a death and the thing's end must have met (they come apart to guests). */
const TOGETHER = 1;
const [GRAVITY, TIPS] = [9, 0.8];

interface RenderBiotaDeadBody extends RenderPopOutThing {
  since: number;
  /** Distance from the middle of the CB where it comes to lie, and how fast it falls there. */
  floor: number;
  speed: number;
  from: THREE.Quaternion;
  to: THREE.Quaternion;
}

/** What this needs of an entry of renderThings. */
type RenderBiotaDeadEntry = Pick<RenderPopOutThing, 'object' | 'typeKey' | 'instanced' | 'thing'> & { thing: { asleep?: boolean }; moves: RenderBiotaMoves | null };

let bodies: RenderBiotaDeadBody[] = [];
const died = new Map<number, { at: number; floor: number }>();
const gone = new Map<number, { at: number; entry: RenderBiotaDeadEntry; shown: boolean }>();
const ON_ITS_SIDE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.35);

/** None on a CB just entered, nor from space. */
export function renderBiotaDead_clear(): void {
  bodies = [];
  died.clear();
  gone.clear();
}

/** News that a thing died; `floor`: where its body comes to lie (distance from the middle of the CB). */
export function renderBiotaDead_died(id: number, floor: number, clock: number): void {
  died.set(id, { at: clock, floor });
}

/** A thing is no longer there: if it died its body stays. */
export function renderBiotaDead_gone(entry: RenderBiotaDeadEntry, clock: number): void {
  if (entry.moves && entry.instanced && entry.thing.holder === 0) gone.set(entry.thing.id, { at: clock, entry, shown: false });
}

/** Each frame: the bodies to draw with the living. */
export function renderBiotaDead_step(clock: number, dt: number): readonly RenderPopOutThing[] {
  for (const [id, { entry }] of gone) if (died.has(id)) {
    renderBiotaDead_lay(entry, died.get(id)!.floor, clock);
    died.delete(id);
    gone.delete(id);
  }
  for (const list of [died, gone]) for (const [id, { at }] of list) if (clock - at > TOGETHER) list.delete(id);
  bodies = bodies.filter((body) => clock - body.since < LIES);
  for (const body of bodies) {
    const { object, since, floor } = body;
    const age = clock - since;
    const falls = object.position.length() > floor + 1e-3;
    const wastes = age > LIES - WASTES;
    body.dirty = falls || age < TIPS + 0.1 || wastes;
    if (falls) {
      body.speed += GRAVITY * dt;
      object.position.setLength(Math.max(floor, object.position.length() - body.speed * dt));
    }
    object.quaternion.slerpQuaternions(body.from, body.to, Math.min(1, age / TIPS) ** 2);
    if (wastes) object.scale.setScalar(Math.max(0.01, (LIES - age) / WASTES));
  }
  // The news comes a frame after the thing's end: until then it is still drawn, or it would blink.
  const last = [...gone.values()].filter((one) => !one.shown).map((one) => ((one.shown = true), { ...one.entry, dirty: true }));
  return last.length ? [...bodies, ...last] : bodies;
}

function renderBiotaDead_lay({ object, typeKey, thing, moves }: RenderBiotaDeadEntry, floor: number, clock: number): void {
  if (moves) renderBiotaMoves_rest(moves, clock);
  object.scale.setScalar(1);
  const from = object.quaternion.clone();
  bodies.push({ object, typeKey, instanced: true, dirty: true, thing, since: clock, floor: Math.min(floor, object.position.length()), speed: 0, from, to: thing.asleep ? from : from.clone().multiply(ON_ITS_SIDE) });
  if (bodies.length > MOST) bodies.shift();
}
