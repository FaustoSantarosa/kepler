// @file Robots' names: the crew's as they typed it; other missions' and alien peoples' from the seed, each its own, an alien one in its people's syllables. Always the same in every browser.
import { chronicleNames_alien } from '../story/chronicleNames';
import { gameCast_ALIEN } from './gameCast';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import type { GameState, GameStateThing } from './gameState';
import { thingTypes_get } from './thingTypes';

const NAMES = ['Bolt', 'Rivet', 'Tuerca', 'Gizmo', 'Marvin', 'Chispa', 'Cog', 'Pixel', 'Sprocket', 'Tornillo', 'Widget', 'Dynamo', 'Lata', 'Piston'];
/** Which thing of an alien people its robot is, among what they name (chronicleNames_alien): past every celestial body's number. */
const ALIEN_THING = 900;

/** '' for a crew's robot nobody named. */
export function gameRobotName_of(state: GameState, robot: GameStateThing): string {
  if (thingTypes_get(robot.type).key === 'robot') return state.robotName;
  if (robot.species >= gameCast_ALIEN) {
    const people = state.species[robot.species - gameCast_ALIEN]?.name ?? '';
    return chronicleNames_alien(state.header.seed, people, ALIEN_THING);
  }
  // Other missions' groups are small numbers in a row: never two alike, nor the crew's own.
  const names = NAMES.filter((name) => name.toLowerCase() !== state.robotName.trim().toLowerCase());
  return names[(gameRandom_below(names.length, state.header.seed, 0, 1, gameRandom_PURPOSE.crew) + robot.species) % names.length];
}
