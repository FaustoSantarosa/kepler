// @file Turns game events into one-shot body animations for the renderer (who did it, which animation), queued until the next frame.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { gameEvents_KIND as K } from '../game/gameEvents';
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
  [K.oxygenGiven]: ['a', 'give'],
  [K.store]: ['b', 'store'],
  [K.pack]: ['b', 'store'],
  [K.unpack]: ['b', 'store'],
  [K.helmetOff]: ['a', 'helmet'],
  [K.helmetOn]: ['a', 'helmet'],
  [K.recharge]: ['b', 'use'],
  [K.suitRepaired]: ['b', 'use'],
  [K.craft]: ['b', 'use'],
  [K.bump]: ['a', 'bump'],
};

let queue: RenderWorldAction[] = [];

/** Notes an event; if it is an action someone did, its animation plays on the next frame. */
export function appActions_note(event: PeerProtocolEvent): void {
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
