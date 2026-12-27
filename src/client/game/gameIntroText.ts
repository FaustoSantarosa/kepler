// @file The words of the robot's introduction (story/introTexts.json, English and Spanish): its opening in the tone of the run's history, one of several ways, then its report (gameIntroFacts).
import texts from '../story/introTexts.json';
import type { GameComposition } from './gameComposition';
import type { GameIntroFacts } from './gameIntroFacts';
import { gameIntroFacts_of, gameIntroFacts_pages } from './gameIntroFacts';
import { gameMaterials_LIST } from './gameMaterials';
import { gamePast_chronicle } from './gamePast';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobotSayText_dome, gameRobotSayText_mission } from './gameRobotSayText';
import type { GameState } from './gameState';
import { worldBody_CONFIG } from './worldBody';

export type GameIntroTextLang = 'en' | 'es';

/** Radiation from which it warns: it hurts a bare head (gameSurvival). */
const RADIATION = 5;

/** What the robot says on a page (1…); '' past the last. */
export function gameIntroText_page(state: GameState, page: number, lang: GameIntroTextLang): string {
  const l = lang === 'es' ? 1 : 0;
  switch (gameIntroFacts_pages(state)[page - 1]) {
    case 'opening': {
      const ways = texts.opening[gamePast_chronicle(state.system, state.past).tone];
      return ways[gameRandom_below(ways.length, state.header.seed, 0, 0, gameRandom_PURPOSE.intro)][l];
    }
    case 'place': return gameIntroText_place(gameIntroFacts_of(state), l);
    case 'ship': return gameIntroText_ship(gameIntroFacts_of(state), l);
    case 'robot': return gameIntroText_robot(gameIntroFacts_of(state), l);
    case 'suits': return gameIntroText_suits(gameIntroFacts_of(state), l);
    case 'mission': return gameRobotSayText_mission(gameIntroFacts_of(state).broken.length > 0, lang);
    case 'dome': return gameRobotSayText_dome(state, lang);
    case 'outside': return gameIntroText_outside(gameIntroFacts_of(state), l);
    case 'helmet': return gameIntroText_helmet(gameIntroFacts_of(state), l);
    default: return '';
  }
}

function gameIntroText_place(f: GameIntroFacts, l: number): string {
  const T = texts.place;
  const where = gameIntroText_fill((f.severity > 0 ? T.crashed : T.landed)[l], { planets: gameIntroText_count(T.planets[l], f.planets), suns: gameIntroText_count(T.suns[l], f.suns) });
  const [planet, moon] = [gameIntroText_nth(T.nth[l], f.planet, l), gameIntroText_nth(T.nthMoon[l], f.moon, l)];
  return `${where} ${gameIntroText_fill((f.moon ? T.onMoon : T.onPlanet)[l], { planet, moon })}`;
}

/** What lives there, then the ship. */
function gameIntroText_ship(f: GameIntroFacts, l: number): string {
  const T = texts.ship;
  const life = f.species === 0 ? texts.life.none : f.species === 1 ? texts.life.one : texts.life.many;
  const said = [gameIntroText_fill(life[l], { n: f.species })];
  if (f.broken.length === 0) return [...said, T.whole[l]].join(' ');
  const devices = f.broken.map((key) => T.devices[key][l]);
  const damage = T.damage[l][Math.min(f.severity, T.damage[l].length - 1)];
  said.push(damage + gameIntroText_fill(T.broken[l][devices.length > 1 ? 1 : 0], { list: gameIntroText_list(devices, l) }));
  const need = gameIntroText_fill((devices.length > 1 ? T.forEach : T.forDevice)[l], { recipe: gameIntroText_recipe(f.repair, l), device: devices[0] });
  return [...said, gameIntroText_fill(T.repair[l], { list: need })].join(' ');
}

function gameIntroText_robot(f: GameIntroFacts, l: number): string {
  const T = texts.robot;
  const parts = [...new Set(f.lost)].map((kind) => gameIntroText_count(T.parts[kind][l], f.lost.filter((k) => k === kind).length));
  return [gameIntroText_fill(T.lost[l], { list: gameIntroText_list(parts, l) }), ...f.without.map((what) => T.without[what][l]), (f.without.length ? T.crucial : T.useful)[l]].join(' ');
}

/** Whose instruments are broken, by name, and that it repairs them once the ship is done. */
function gameIntroText_suits(f: GameIntroFacts, l: number): string {
  const T = texts.suits;
  const said = f.suits.map(({ name, broken }) => gameIntroText_fill(T.whose[l], { name, list: gameIntroText_list(broken.map((key) => T.instruments[key][l]), l) }));
  const recipe = gameIntroText_recipe(f.repairSuit, l);
  return [T.damaged[l], ...said, gameIntroText_fill((f.broken.length ? T.afterShip : T.now)[l], { recipe })].join(' ');
}

/** The air, then the soil, then the temperature (user 2026-12-27). */
function gameIntroText_outside(f: GameIntroFacts, l: number): string {
  const T = texts.outside;
  const air = (T.airs as Record<string, string[]>)[f.air];
  const materials = gameIntroText_list(f.soil.map((key) => texts.ship.materials[key][l]), l);
  return [
    gameIntroText_fill((air ? T.air : T.noAir)[l], { air: air?.[l] ?? '' }),
    gameIntroText_fill((materials ? T.soil : T.soilOnly)[l], { ground: T.grounds[f.ground][l], materials }),
    gameIntroText_fill(T.temperature[l], { degrees: f.temperature }),
  ].join(' ');
}

/** Wear it, and why; or leave it, and what each way costs. */
function gameIntroText_helmet(f: GameIntroFacts, l: number): string {
  const T = texts.helmet;
  if (f.helmet === 'none') return [T.none[l], T.without[l]].join(' ');
  const cold = f.coldest < worldBody_CONFIG.habitable.temperature[0];
  const why = f.helmet === 'later' ? (cold ? T.laterCold : T.laterHot) : T[f.helmet];
  const said = [gameIntroText_fill(why[l], { degrees: cold ? f.coldest : f.hottest })];
  if (f.radiation >= RADIATION) said.push(T.radiation[l]);
  return said.join(' ');
}

/** "1u of iron and 1u of copper" ("1u de hierro y 1u de cobre"). */
function gameIntroText_recipe(units: GameComposition, l: number): string {
  return gameIntroText_list(units.flatMap((n, i) => (n > 0 ? [gameIntroText_fill(texts.ship.unit[l], { n, material: texts.ship.materials[gameMaterials_LIST[i]][l] })] : [])), l);
}

/** "a, b and c". */
function gameIntroText_list(items: string[], l: number): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${texts.and[l]} ${items[items.length - 1]}`;
}

/** One, or several with their number. */
function gameIntroText_count([one, many]: string[], n: number): string {
  return n === 1 ? one : gameIntroText_fill(many, { n });
}

function gameIntroText_nth(words: string[], n: number, l: number): string {
  return words[n - 1] ?? `${n}${l === 1 ? 'º' : 'th'}`;
}

function gameIntroText_fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all));
}
