// @file NPC speech: 'say' events become text bubbles for a few seconds (one per speaker, the newest wins).
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { thingTypes_get } from '../game/thingTypes';
import type { RenderBubblesBubble } from '../render/renderBubbles';
import { uiPhrases_text } from '../ui/uiPhrases';
import { uiText_thing } from '../ui/uiText';

const SHOW_MS = 4500;
const bubbles = new Map<number, { text: string; until: number }>();

/** A say event (a = speaker, b = phrase, c = a thing type it names). */
export function appBubbles_say(event: PeerProtocolEvent): void {
  const thingName = event.c ? uiText_thing(thingTypes_get(event.c).key) : '';
  bubbles.set(event.a, { text: uiPhrases_text(event.b, thingName), until: performance.now() + SHOW_MS });
}

export function appBubbles_list(): RenderBubblesBubble[] {
  const now = performance.now();
  const list: RenderBubblesBubble[] = [];
  for (const [thingId, bubble] of bubbles) {
    if (bubble.until < now) bubbles.delete(thingId);
    else list.push({ thingId, text: bubble.text });
  }
  return list;
}

export function appBubbles_clear(): void {
  bubbles.clear();
}
