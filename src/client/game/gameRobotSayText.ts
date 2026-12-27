// @file The words of what the crew's robot asks for (story/robotTexts.json, English and Spanish), from a `say` event of gameRobotSay; and its plan, a page of its introduction (gameIntroText).
import intro from '../story/introTexts.json';
import texts from '../story/robotTexts.json';
import type { GameComposition } from './gameComposition';
import { gameMaterials_LIST } from './gameMaterials';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRobotSay_BUILDS, gameRobotSay_PHRASE, gameRobotSay_clue, gameRobotSay_unpack } from './gameRobotSay';
import type { GameState } from './gameState';
import { thingTypes_get } from './thingTypes';

type Lang = 'en' | 'es';

/** The words of a phrase with what it names; '' = not one of these. `turn`: which way of saying it. `thing`: the name of what it made. */
export function gameRobotSayText_line(state: GameState, phrase: number, packed: number, lang: Lang, turn: number, thing = ''): string {
  const l = lang === 'es' ? 1 : 0;
  const P = gameRobotSay_PHRASE;
  if (phrase === gameRobot_PHRASE.weapon) return gameRobotSayText_fill(gameRobotSayText_way(texts.weapon, turn)[l], { thing });
  if (phrase === gameRobot_PHRASE.crafted && thingTypes_get(packed).key === 'robotPart') return gameRobotSayText_way(texts.grown, turn)[l];
  const key = (Object.keys(P) as (keyof typeof P)[]).find((k) => P[k] === phrase);
  if (!key) return '';
  const { missing, extra } = gameRobotSay_unpack(packed);
  const build = gameRobotSay_BUILDS[extra];
  const way = key === 'part' ? texts.part[(build in texts.part ? build : 'storage') as keyof typeof texts.part] : gameRobotSayText_way(texts[key], turn);
  const what = gameRobotSayText_what(build, l);
  return gameRobotSayText_fill(way[l], {
    list: gameRobotSayText_list(missing, l, true), names: gameRobotSayText_list(missing, l, false), what, What: what.charAt(0).toUpperCase() + what.slice(1),
    place: key === 'travel' ? gameRobotSayText_place(state, extra, l) : '',
  });
}

/** Its plan: what the crew is here to do. */
export function gameRobotSayText_mission(broken: boolean, lang: Lang): string {
  const l = lang === 'es' ? 1 : 0;
  const M = texts.mission;
  return [broken ? M.ship : M.whole, M.robot].map((t) => t[l]).join(' ');
}

/** The other half of it: the dome that will save them, and where to start. */
export function gameRobotSayText_dome(state: GameState, lang: Lang): string {
  const { dome, clue } = texts.mission;
  return [dome, ...(gameRobotSay_clue(state) ? [clue] : [])].map((t) => t[lang === 'es' ? 1 : 0]).join(' ');
}

function gameRobotSayText_way(ways: string[][], turn: number): string[] {
  return ways[turn % ways.length];
}

function gameRobotSayText_what(build: string, l: number): string {
  const devices: Record<string, string[]> = { ...intro.ship.devices, ...intro.suits.instruments, suitBattery: intro.suits.instruments.battery };
  return devices[build]?.[l] ?? '';
}

function gameRobotSayText_list(units: GameComposition, l: number, amounts: boolean): string {
  const items = units.flatMap((n, i) => {
    if (n <= 0) return [];
    const material = (intro.ship.materials as Record<string, string[]>)[gameMaterials_LIST[i]][l];
    return [amounts ? gameRobotSayText_fill(intro.ship.unit[l], { n, material }) : material];
  });
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${intro.and[l]} ${items[items.length - 1]}`;
}

/** "the second moon of the third planet". */
export function gameRobotSayText_place({ system }: GameState, index: number, l: number): string {
  const body = system.bodies[index];
  if (!body) return '';
  const home = body.kind === 'moon' ? system.bodies[body.parent] : body;
  const planet = system.bodies.filter((b) => b.kind === 'planet').sort((a, b) => a.slot - b.slot).indexOf(home);
  const moon = system.bodies.filter((b) => b.kind === 'moon' && b.parent === home.index).sort((a, b) => a.orbitRadius - b.orbitRadius).indexOf(body);
  const { nth, nthMoon } = intro.place;
  const gameRobotSayText_nth = (words: string[], n: number) => words[n] ?? `${n + 1}${l ? 'º' : 'th'}`;
  const [first, second] = [gameRobotSayText_nth(nth[l], planet), gameRobotSayText_nth(nthMoon[l], moon)];
  if (body.kind === 'moon') return l ? `la ${second} luna del ${first} planeta` : `the ${second} moon of the ${first} planet`;
  return l ? `el ${first} planeta` : `the ${first} planet`;
}

function gameRobotSayText_fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));
}
