// @file Turns game events into one-shot body animations for the renderer (who did it, which animation), queued until the next frame.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { gameEvents_KIND as K } from '../game/gameEvents';
import { ecoDeed_DONE as D } from '../game/ecoDeed';
import type { RenderWorldAction } from '../render/renderWorld';

/** Event kind → which field holds the doer ('a' or 'b') and the animation. */
const BY_KIND: Partial<Record<number, [field: 'a' | 'b', action: RenderWorldAction['action']]>> = {
  [K.punch]: ['a', 'punch'],
  [K.grab]: ['b', 'grab'],
  [K.drop]: ['b', 'drop'],
  [K.throw]: ['b', 'throw'],
  [K.eat]: ['a', 'eat'],
  [K.jump]: ['a', 'jump'],
  [K.land]: ['a', 'land'],
  [K.give]: ['b', 'give'],
  [K.swing]: ['a', 'swing'],
  [K.exchange]: ['a', 'exchange'],
  [K.assemble]: ['b', 'use'],
  [K.pack]: ['b', 'store'],
  [K.unpack]: ['b', 'store'],
  [K.helmetOff]: ['a', 'helmet'],
  [K.helmetOn]: ['a', 'helmet'],
  [K.craft]: ['b', 'use'],
  [K.bump]: ['a', 'bump'],
};

/** What came of an ecosystem's individual's step → its animation, in this order. Being hit shows as a jolt back. */
const DEEDS: [bit: number, action: RenderWorldAction['action'], angle?: number][] = [
  [D.hurt, 'bump', Math.PI], [D.missed, 'strike'], [D.ate, 'eat'], [D.gave, 'strike'], [D.worked, 'use'], [D.bred, 'birth'], [D.wooed, 'birth'], [D.left, 'excrete'],
];

let queue: RenderWorldAction[] = [];

/** Notes an event; if it is an action someone did, its animation plays on the next frame. */
export function appActions_note(event: PeerProtocolEvent): void {
  if (event.kind === K.deed) for (const [bit, action, angle] of DEEDS) if (event.b & bit) queue.push({ thingId: event.a, action, angle });
  // c = the ground its body falls to.
  if (event.kind === K.body || event.kind === K.death) queue.push({ thingId: event.a, action: 'die', angle: event.c });
  if (event.kind === K.damage) queue.push({ thingId: event.a, action: 'hurt', angle: event.b });
  // Light from one to another (renderBolts): `angle` = whom it reaches.
  if (event.kind === K.shot || event.kind === K.magic) queue.push({ thingId: event.a, action: event.kind === K.shot ? 'shot' : 'magic', angle: event.b });
  const entry = BY_KIND[event.kind];
  if (!entry) return;
  const thingId = event[entry[0]];
  if (!thingId) return;
  // bump: b = blocked direction offset + 12, in 24 steps (+ = left of facing).
  const angle = event.kind === K.bump ? ((event.b - 12) * Math.PI * 2) / 24 : undefined;
  queue.push({ thingId, action: entry[1], angle });
}

/** The animations to start this frame (empties the queue). */
export function appActions_take(): RenderWorldAction[] {
  const list = queue;
  queue = [];
  return list;
}
