// @file What a thing is called on screen: a robot's part by its kind, someone by the name the crew knows, the two suspicious substances by what they do once this player has tasted one, anything else by its type. What it is made of is in the bubble over it (appMatter), not here.
import { gameCrew_name } from '../game/gameCrew';
import { gameMeetText_label } from '../game/gameMeetText';
import { gameRobotKit_part } from '../game/gameRobotKit';
import type { GameState, GameStateThing } from '../game/gameState';
import { gameTales_drawn } from '../game/gameTales';
import { thingTypes_get } from '../game/thingTypes';
import { uiNames_part } from '../ui/uiNames';
import { uiText_t, uiText_thing } from '../ui/uiText';

/** '' when it is no longer there. `viewer`: the astronaut whose keys it is written by. */
export function appNames_of(state: GameState, id: number, viewer = 0): string {
  const thing = state.things.get(id);
  if (!thing) return '';
  const { key } = thingTypes_get(thing.type);
  const part = key === 'robotPart' ? gameRobotKit_part(thing)?.kind ?? '' : '';
  const own = part ? uiNames_part(part) : key === 'robot' ? state.robotName : gameCrew_name(state, id) || appNames_speaker(state, thing);
  if (own) return own;
  if (state.suits.get(viewer)?.tasted && (key === 'redBerry' || key === 'healRoot')) return uiText_thing(key === 'redBerry' ? 'harmful' : 'healing');
  return uiText_thing(key === 'record' ? gameTales_drawn(state, thing).key : key);
}

/** What is over a speaker's head: its name, or what it seems to be; '' while nothing is. */
export function appNames_speaker(state: GameState, thing: GameStateThing): string {
  const label = gameMeetText_label(state, thing);
  return !label ? '' : 'name' in label ? label.name : uiText_t(`tag_${label.seems}`);
}
