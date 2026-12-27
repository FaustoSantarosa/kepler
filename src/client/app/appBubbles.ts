// @file NPC speech: 'say' events become text bubbles for a few seconds (one per speaker, the newest wins); plus the
// helper text over the thing a hand would act on; what things near the player are made of (appMatter); the name tags of the crew, its robot
// and its ship (always shown, helmet or not), of whoever else speaks (gameMeetText), and of a record while the player reads it.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { crewColors_SHIP, crewColors_other } from '../../shared/crewColors';
import { matterColors_RECORD, matterColors_ink } from '../../shared/matterColors';
import { gameCrew_color, gameCrew_mates, gameCrew_name } from '../game/gameCrew';
import { gameMeetText_record } from '../game/gameMeetText';
import { gameRobot_PHRASE } from '../game/gameRobot';
import { gameRobotSayText_line } from '../game/gameRobotSayText';
import { gameShip_find } from '../game/gameShip';
import type { GameState, GameStatePlayer } from '../game/gameState';
import { lifeOpinion_group } from '../game/lifeOpinion';
import { thingTypes_get } from '../game/thingTypes';
import { renderActor_night } from '../render/renderActor';
import type { RenderBubblesBubble } from '../render/renderBubbles';
import { renderBubbles_setNight } from '../render/renderBubbles';
import { speechBubble_isNight } from '../ui/speechBubble';
import { uiPhrases_text } from '../ui/uiPhrases';
import { uiText_language, uiText_thing } from '../ui/uiText';
import { appMatter_bubbles } from './appMatter';
import { appNames_speaker } from './appNames';
import { appTranslate_words } from './appTranslate';

const SHOW_MS = 4500;
const LETTER_MS = 55;
/** A line stays this long after the conversation it was said in. */
const AFTER_MS = 600;
const bubbles = new Map<number, { text: string; until: number }>();
/** Whom this player is in a conversation with (0 = nobody): its last line stays. */
let talking = 0;
/** The helper text over the thing in front of the local player ("J Grab · K Punch"), set by the HUD. */
let hint: RenderBubblesBubble | null = null;

/** What a say event says (a = speaker, b = phrase, c = a thing type it names, or what the crew's robot asks for: gameRobotSay), and how long it is read. */
export function appBubbles_words(state: GameState, event: PeerProtocolEvent): { text: string; ms: number } {
  const turn = Math.floor(state.header.tick / 160 / 5);
  const asked = gameRobotSayText_line(state, event.b, event.c, uiText_language(), turn, event.b === gameRobot_PHRASE.weapon ? uiText_thing(thingTypes_get(event.c).key) : '');
  const text = asked || uiPhrases_text(event.b, event.c ? uiText_thing(thingTypes_get(event.c).key) : '');
  return { text, ms: Math.max(SHOW_MS, text.length * LETTER_MS) };
}

export function appBubbles_say(state: GameState, event: PeerProtocolEvent): void {
  const { text, ms } = appBubbles_words(state, event);
  appBubbles_show(event.a, text, ms);
}

/** A text over a thing for a while (told history). */
export function appBubbles_show(thingId: number, text: string, ms: number): void {
  bubbles.set(thingId, { text, until: performance.now() + ms });
}

/** `marked`: the things the player's keys would act on. */
export function appBubbles_list(state: GameState, talkId = 0, me?: GameStatePlayer, marked: readonly number[] = []): RenderBubblesBubble[] {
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
  if (me) list.push(...appMatter_bubbles(state, me, marked));
  list.push(...appBubbles_names(state), ...appBubbles_others(state, talkId));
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

/** Speakers who are not of the crew: their color on black, like it. A record is a thing: white on its own color, and only while the player is with it. */
function appBubbles_others(state: GameState, talkId: number): RenderBubblesBubble[] {
  const list: RenderBubblesBubble[] = [];
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || thing.health <= 0 || (!thing.known && thing.species === 0)) continue;
    const text = appNames_speaker(state, thing);
    if (text) list.push({ thingId: thing.id, text, nameColor: crewColors_other(lifeOpinion_group(thing)) });
  }
  const record = state.things.get(talkId);
  const title = record && gameMeetText_record(state, record, uiText_language());
  if (title) list.push({ thingId: talkId, text: title, nameColor: matterColors_ink(matterColors_RECORD), back: matterColors_RECORD });
  return list;
}

export function appBubbles_clear(): void {
  bubbles.clear();
  hint = null;
}
