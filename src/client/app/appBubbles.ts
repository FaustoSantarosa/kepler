// @file NPC speech: 'say' events become text bubbles for a few seconds (one per speaker, the newest wins); plus the
// helper text over the thing a hand would act on; the name tags of the crew, its robot and its ship (always shown, helmet or not).
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { crewColors_SHIP } from '../../shared/crewColors';
import { gameCrew_color, gameCrew_mates, gameCrew_name } from '../game/gameCrew';
import { gameShip_find } from '../game/gameShip';
import type { GameState } from '../game/gameState';
import { thingTypes_get } from '../game/thingTypes';
import { renderActor_night } from '../render/renderActor';
import type { RenderBubblesBubble } from '../render/renderBubbles';
import { renderBubbles_setNight } from '../render/renderBubbles';
import { speechBubble_isNight } from '../ui/speechBubble';
import { uiPhrases_text } from '../ui/uiPhrases';
import { uiText_thing } from '../ui/uiText';
import { appTranslate_words } from './appTranslate';

const SHOW_MS = 4500;
/** A line stays this long after the conversation it was said in. */
const AFTER_MS = 600;
const bubbles = new Map<number, { text: string; until: number }>();
/** Whom this player is in a conversation with (0 = nobody): its last line stays. */
let talking = 0;
/** The helper text over the thing in front of the local player ("J Grab · K Punch"), set by the HUD. */
let hint: RenderBubblesBubble | null = null;

/** A say event (a = speaker, b = phrase, c = a thing type it names). */
export function appBubbles_say(event: PeerProtocolEvent): void {
  const thingName = event.c ? uiText_thing(thingTypes_get(event.c).key) : '';
  appBubbles_show(event.a, uiPhrases_text(event.b, thingName), SHOW_MS);
}

/** A text over a thing for a while (told history). */
export function appBubbles_show(thingId: number, text: string, ms: number): void {
  bubbles.set(thingId, { text, until: performance.now() + ms });
}

export function appBubbles_list(state: GameState, talkId = 0): RenderBubblesBubble[] {
  const left = talking !== talkId ? bubbles.get(talking) : undefined;
  if (left) left.until = performance.now() + AFTER_MS;
  talking = talkId;
  renderBubbles_setNight(speechBubble_isNight(renderActor_night()));
  const now = performance.now();
  const list: RenderBubblesBubble[] = [];
  for (const [thingId, bubble] of bubbles) {
    if (bubble.until < now && thingId !== talking) bubbles.delete(thingId);
    else list.push({ thingId, ...appTranslate_words(state, thingId, bubble.text) });
  }
  if (hint) list.push(hint);
  list.push(...appBubbles_names(state));
  return list;
}

/** Shows (or with thingId 0 hides) the helper text over a thing. */
export function appBubbles_setHint(thingId: number, text: string): void {
  hint = thingId && text ? { thingId, text, hint: true } : null;
}

/** Whose name shows in 3D: the comm bars' names and colors, and the ship's. Whoever is not drawn (aboard, on another body) gets none (renderBubbles). */
function appBubbles_names(state: GameState): RenderBubblesBubble[] {
  const list = gameCrew_mates(state).map((mate) => ({ thingId: mate.id, text: gameCrew_name(state, mate.id) || state.robotName || uiText_thing('robot'), nameColor: gameCrew_color(state, mate.id) }));
  const ship = gameShip_find(state);
  if (ship) list.push({ thingId: ship.id, text: uiText_thing('ship'), nameColor: crewColors_SHIP });
  return list;
}

export function appBubbles_clear(): void {
  bubbles.clear();
  hint = null;
}
