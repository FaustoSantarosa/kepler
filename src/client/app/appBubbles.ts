// @file NPC speech: 'say' events become text bubbles for a few seconds (one per speaker, the newest wins); plus the
// helper text over the thing a hand would act on; the crew's name tags (shown while the local helmet is on).
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { thingTypes_get } from '../game/thingTypes';
import type { RenderBubblesBubble } from '../render/renderBubbles';
import { uiPhrases_garble, uiPhrases_text } from '../ui/uiPhrases';
import { uiText_thing } from '../ui/uiText';

const SHOW_MS = 4500;
const bubbles = new Map<number, { text: string; until: number }>();
/** The helper text over the thing in front of the local player ("J Grab · K Punch"), set by the HUD. */
let hint: RenderBubblesBubble | null = null;
/** Name tags over the other crew members, set by the HUD (empty without the helmet). */
let names: RenderBubblesBubble[] = [];

/** A say event (a = speaker, b = phrase, c = a thing type it names). `understood` false = no working translator. */
export function appBubbles_say(event: PeerProtocolEvent, understood = true): void {
  const thingName = event.c ? uiText_thing(thingTypes_get(event.c).key) : '';
  const text = uiPhrases_text(event.b, thingName);
  bubbles.set(event.a, { text: understood ? text : uiPhrases_garble(text), until: performance.now() + SHOW_MS });
}

export function appBubbles_list(): RenderBubblesBubble[] {
  const now = performance.now();
  const list: RenderBubblesBubble[] = [];
  for (const [thingId, bubble] of bubbles) {
    if (bubble.until < now) bubbles.delete(thingId);
    else list.push({ thingId, text: bubble.text });
  }
  if (hint) list.push(hint);
  list.push(...names);
  return list;
}

/** Shows (or with thingId 0 hides) the helper text over a thing. */
export function appBubbles_setHint(thingId: number, text: string): void {
  hint = thingId && text ? { thingId, text, hint: true } : null;
}

/** Name tags over these crew members (thing id, name, player id for the color); [] hides them all. */
export function appBubbles_setNames(list: readonly { thingId: number; name: string; playerId: string }[]): void {
  names = list.map((n) => ({ thingId: n.thingId, text: n.name, namePlayerId: n.playerId }));
}

export function appBubbles_clear(): void {
  bubbles.clear();
  hint = null;
  names = [];
}
