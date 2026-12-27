// @file The other missions' comm bars, one per mission, drawn like the crew's ship's: its name, its captain on the second line, a hexagon per survivor, and what they call out (game/gameMissionsCall).
import { crewColors_other } from '../../shared/crewColors';
import type { GameMissionsCall } from '../game/gameMissionsCall';
import { gameMissionsCall_all } from '../game/gameMissionsCall';
import type { GameState } from '../game/gameState';
import type { HudViewComm, HudViewPlace } from '../ui/hudView';
import { uiText_language, uiText_t } from '../ui/uiText';

/** Their bars and people have no thing: numbers below 0, by group. */
const MOST = 10;

/** Worked out once per tick. */
let last: { state: GameState | null; tick: number; lang: string; calls: GameMissionsCall[] } = { state: null, tick: -1, lang: '', calls: [] };

export function appHudMissions_bars(state: GameState): { places: HudViewPlace[]; comm: HudViewComm[] } {
  const lang = uiText_language();
  const { tick } = state.header;
  if (last.state !== state || last.tick !== tick || last.lang !== lang) last = { state, tick, lang, calls: gameMissionsCall_all(state, lang) };
  const places: HudViewPlace[] = [];
  const comm: HudViewComm[] = [];
  for (const call of last.calls) {
    const color = crewColors_other(call.group);
    const members = Array.from({ length: Math.min(MOST, call.count) }, (_, i) => -(call.group * MOST + i + 1));
    places.push({ id: -call.group, title: call.title, second: uiText_t('captain', { name: call.captain }), secondColor: color, members, aliens: [], captain: members[0] });
    members.forEach((id, i) => comm.push({
      id, name: call.captain, color, me: false, npc: true, level: 0, text: i ? '' : call.text, said: call.number, emitter: true, receiver: true, wave: 0,
    }));
  }
  return { places, comm };
}
