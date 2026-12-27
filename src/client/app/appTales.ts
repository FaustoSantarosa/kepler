// @file Told history in speech bubbles, and in a robot's comm bar: a `tell` event says who tells which line; each browser puts it into words in its own language (game/gameTalesText). Long lines stay longer.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import type { GameState } from '../game/gameState';
import { gameMeetText_line } from '../game/gameMeetText';
import { gameTales_heard } from '../game/gameTales';
import { gameTalesText_line } from '../game/gameTalesText';
import { uiText_language } from '../ui/uiText';
import { appBubbles_show } from './appBubbles';
import { appHudView_told } from './appHudView';

/** Reading time: at least this, and this much per letter (ms). */
const LEAST_MS = 4500;
const LETTER_MS = 55;

export function appTales_tell(state: GameState, event: PeerProtocolEvent): void {
  gameTales_heard(state, event.b, event.c);
  appTales_show(state, event.a, gameTalesText_line(state, event.b, event.c, uiText_language()));
}

/** The first words of a conversation (gameMeet): shown and rolled the same way. */
export function appTales_meet(state: GameState, event: PeerProtocolEvent): void {
  appTales_show(state, event.a, gameMeetText_line(state, event.a, event.b, event.c, uiText_language()));
}

function appTales_show(state: GameState, speaker: number, text: string): void {
  if (!text) return;
  const ms = Math.max(LEAST_MS, text.length * LETTER_MS);
  appBubbles_show(speaker, text, ms);
  appHudView_told(state, speaker, text, ms); // a robot's rolls in its comm bar too
}
