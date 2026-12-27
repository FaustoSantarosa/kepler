// @file What a thing is called on screen: rocks and batteries by their type and what they are made of ("rock (2Fe)", user 2026-12-27), other raw matter (trees, wood) by its material, a robot's part by its kind, someone by their name, anything else by its type.
import { gameComposition_of } from '../game/gameComposition';
import { gameCrew_name } from '../game/gameCrew';
import { gameMaterials_LIST, gameMaterials_isRock } from '../game/gameMaterials';
import { gameRobotKit_isRobot, gameRobotKit_part } from '../game/gameRobotKit';
import { gameRobotName_of } from '../game/gameRobotName';
import type { GameState, GameStateThing } from '../game/gameState';
import { gameTales_drawn } from '../game/gameTales';
import { thingTypes_get } from '../game/thingTypes';
import { uiNames_material, uiNames_part, uiNames_symbol } from '../ui/uiNames';
import { uiText_thing } from '../ui/uiText';

/** What counts as raw matter besides rocks. Food keeps its name: fruit, red berry and heal root are all carbon, but feed, poison and heal. */
const RAW: ReadonlySet<string> = new Set(['tree', 'wood', 'grass']);

/** '' when it is no longer there. */
export function appNames_of(state: GameState, id: number): string {
  const thing = state.things.get(id);
  if (!thing) return '';
  const { key } = thingTypes_get(thing.type);
  const part = key === 'robotPart' ? gameRobotKit_part(thing)?.kind ?? '' : '';
  if (gameMaterials_isRock(key) || key === 'battery' || part === 'battery') return `${part ? uiNames_part(part) : uiText_thing(key)} (${appNames_formula(state, thing)})`;
  const own = part ? uiNames_part(part)
    : key === 'robot' ? state.robotName
      : gameRobotKit_isRobot(thing) ? gameRobotName_of(state, thing)
        : key === 'astronaut' ? gameCrew_name(state, id)
          : RAW.has(key) ? appNames_material(state, thing) : '';
  return own || uiText_thing(key === 'record' ? gameTales_drawn(state, thing).key : key);
}

/** What it is made of, in symbols: 2Fe, Fe+Li. */
function appNames_formula(state: GameState, thing: GameStateThing): string {
  return gameComposition_of(state, thing).flatMap((n, i) => (n > 0 ? [`${n > 1 ? n : ''}${uiNames_symbol(gameMaterials_LIST[i])}`] : [])).join('+');
}

/** What a punch lands on: a rock as above; else its material when it has only one, or '' (user 2026-12-27). Gases and liquids in a body count too. */
export function appNames_pure(state: GameState, id: number): string {
  const thing = state.things.get(id);
  if (!thing) return '';
  const { key } = thingTypes_get(thing.type);
  if (gameMaterials_isRock(key)) return appNames_of(state, id);
  const units = state.species.find((s) => s.typeKey === key)?.units ?? gameComposition_of(state, thing);
  return units.filter((n) => n > 0).length === 1 ? appNames_material(state, thing) : '';
}

/** The material it has most of. */
function appNames_material(state: GameState, thing: GameStateThing): string {
  const units = gameComposition_of(state, thing);
  return uiNames_material(gameMaterials_LIST[units.indexOf(Math.max(...units))] ?? '');
}
