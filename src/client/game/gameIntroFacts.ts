// @file What the robot has to report before the game begins, read from the state: where the crew landed, what lives there, what is broken and what mending it takes, what the robot lost, the crew's broken suit instruments, the outside (air, soil, temperature) and whether helmets are needed. And so which pages its introduction has.
import { config_ROBOT_KINDS } from '../../shared/config';
import { gameCave_zone } from './gameCave';
import type { GameComposition } from './gameComposition';
import { gameCrew_list, gameCrew_name } from './gameCrew';
import { gameRobot_mendCost } from './gameRobot';
import type { GameMaterialsKey } from './gameMaterials';
import { gameMaterials_CONFIG } from './gameMaterials';
import { gameMaterialsCb_of } from './gameMaterialsCb';
import type { GameRobotKitKind } from './gameRobotKit';
import { gameRobotKit_isLost, gameRobotKit_of, gameRobotKit_part } from './gameRobotKit';
import { gameRobotSuit_cost } from './gameRobotSuit';
import { gameShip_find } from './gameShip';
import type { GameShipDevicesKey } from './gameShipDevices';
import { gameShipDevices_broken } from './gameShipDevices';
import type { GameState, GameStateThing } from './gameState';
import type { GameSuitBrokenKey } from './gameSuitBroken';
import { gameSuitBroken_of } from './gameSuitBroken';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';
import { worldBody_CONFIG } from './worldBody';
import type { WorldBodyGameZone } from './worldBodyGame';
import { worldPlanet_MATERIAL } from './worldPlanet';

/** The introduction's parts, in order; `mission`, `dome` = its plan (gameRobotSayText); `robot` only when it lost something, `suits` only when one has something broken. */
export type GameIntroFactsPage = 'opening' | 'place' | 'ship' | 'robot' | 'suits' | 'mission' | 'dome' | 'outside' | 'helmet';

/**
 * Whether the helmet is needed by the ship: `none` = the air can be breathed all day and night; `later` = now, but not all
 * day; `cold` and `hot` = there is oxygen, at a temperature nobody can breathe; `air` = no oxygen.
 */
export type GameIntroFactsHelmet = 'none' | 'later' | 'cold' | 'hot' | 'air';

export interface GameIntroFacts {
  suns: number;
  planets: number;
  /** The planet's place from the suns, and the moon's from its planet (0 = they are on the planet itself). */
  planet: number;
  moon: number;
  /** 0 landed … 3 the worst crash. */
  severity: number;
  /** Different species seen on this CB, plants too. */
  species: number;
  broken: GameShipDevicesKey[];
  /** Materials that repair one system. */
  repair: GameComposition;
  /** Kinds of the parts the robot lost, one each time. */
  lost: GameRobotKitKind[];
  /** What it cannot do without them. */
  without: ('laser' | 'storage' | 'moves')[];
  /** Whose suits have something broken, what, and the materials that repair one instrument. */
  suits: { name: string; broken: GameSuitBrokenKey[] }[];
  repairSuit: GameComposition;
  air: string;
  /** What most of the ground round the ship is, and the materials of the CB's surface, the most frequent first. */
  ground: keyof typeof worldPlanet_MATERIAL;
  soil: GameMaterialsKey[];
  /** By the ship: now, and the least and most of one day. */
  temperature: number;
  coldest: number;
  hottest: number;
  helmet: GameIntroFactsHelmet;
  /** Under the sun: none where there is air (gameRadiation). */
  radiation: number;
}

/** A robot is never built with more parts than its lost bits count (gameRobotKit). */
const MOST_PARTS = 56;
/** Cells round the ship whose ground counts, and how many moments of the day are looked at. */
const GROUND_RINGS = 4;
const DAY_STEPS = 48;

export function gameIntroFacts_robot(state: GameState): GameStateThing | undefined {
  for (const thing of state.things.values()) if (thingTypes_get(thing.type).key === 'robot') return thing;
  return undefined;
}

export function gameIntroFacts_pages(state: GameState): GameIntroFactsPage[] {
  return ['opening', 'place', 'ship', ...(gameIntroFacts_lost(state).length ? (['robot'] as const) : []), ...(gameIntroFacts_suits(state).length ? (['suits'] as const) : []), 'mission', 'dome', 'outside', 'helmet'];
}

export function gameIntroFacts_of(state: GameState): GameIntroFacts {
  const { system, planet } = state;
  const body = system.bodies[planet.bodyIndex];
  const home = body.kind === 'moon' ? system.bodies[body.parent] : body;
  const planets = system.bodies.filter((b) => b.kind === 'planet').sort((a, b) => a.slot - b.slot);
  const moons = system.bodies.filter((b) => b.kind === 'moon' && b.parent === home.index).sort((a, b) => a.orbitRadius - b.orbitRadius);
  const species = new Set<number>();
  for (const thing of state.things.values()) if (thing.body === state.here && thing.health > 0 && thingTypes_isGenerated(thing.type)) species.add(thing.type);

  const ship = gameShip_find(state);
  const broken = ship ? gameShipDevices_broken(ship) : [];
  const zone = ship ? gameCave_zone(state, ship) : null;
  const day = ship ? gameIntroFacts_day(state, ship, body.dayTicks) : [];
  const temperature = zone?.temperature ?? planet.temperature;

  const robot = gameIntroFacts_robot(state);
  const lost = gameIntroFacts_lost(state);
  const kit = robot && gameRobotKit_of(state, robot);
  const without: GameIntroFacts['without'] = [];
  if (kit && lost.includes('laser') && kit.laser === 0) without.push('laser');
  if (kit && lost.includes('storage') && kit.stores.length === 0) without.push('storage');
  if (kit && (lost.includes('wheels') || lost.includes('helix')) && !kit.moves) without.push('moves');
  return {
    suns: system.bodies.filter((b) => b.kind === 'star').length, planets: planets.length, planet: planets.indexOf(home) + 1, moon: moons.indexOf(body) + 1,
    severity: state.header.crashSeverity, species: species.size, broken,
    repair: gameRobot_mendCost(),
    lost, without, suits: gameIntroFacts_suits(state), repairSuit: gameRobotSuit_cost(),
    air: zone?.ambient ?? planet.air, ground: gameIntroFacts_ground(state, ship?.cell ?? 0), soil: gameIntroFacts_soil(state),
    temperature, coldest: Math.min(temperature, ...day.map((z) => z.temperature)), hottest: Math.max(temperature, ...day.map((z) => z.temperature)),
    helmet: gameIntroFacts_helmet(zone, day), radiation: planet.air === 'none' ? planet.radiation : 0,
  };
}

function gameIntroFacts_suits(state: GameState): GameIntroFacts['suits'] {
  return gameCrew_list(state).map((astro) => ({ name: gameCrew_name(state, astro.id), broken: gameSuitBroken_of(state, astro) })).filter((s) => s.broken.length > 0);
}

/** The air and temperature where the ship stands, through one day from now. */
function gameIntroFacts_day(state: GameState, ship: GameStateThing, dayTicks: number): WorldBodyGameZone[] {
  return Array.from({ length: DAY_STEPS }, (_, i) => {
    const tick = state.header.tick + Math.floor((i * dayTicks) / DAY_STEPS);
    return gameCave_zone({ ...state, header: { ...state.header, tick } }, ship);
  });
}

function gameIntroFacts_helmet(now: WorldBodyGameZone | null, day: WorldBodyGameZone[]): GameIntroFactsHelmet {
  if (now?.ambient !== 'oxygen') return 'air';
  if (!now.breathable) return now.temperature < worldBody_CONFIG.habitable.temperature[0] ? 'cold' : 'hot';
  return day.every((z) => z.breathable) ? 'none' : 'later';
}

/** The kind of ground most cells round the ship have. */
function gameIntroFacts_ground(state: GameState, cell: number): GameIntroFacts['ground'] {
  const counts = new Map<number, number>();
  for (const c of hexGrid_ring(state.grid, cell, GROUND_RINGS)) counts.set(state.material[c], (counts.get(state.material[c]) ?? 0) + 1);
  const most = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  return (Object.keys(worldPlanet_MATERIAL) as GameIntroFacts['ground'][]).find((key) => worldPlanet_MATERIAL[key] === most) ?? 'soil';
}

/** What the rocks on the surface are made of: those of the caves are not known from here. */
function gameIntroFacts_soil(state: GameState): GameMaterialsKey[] {
  const { rocks } = gameMaterials_CONFIG;
  return gameMaterialsCb_of(state.system, state.planet.bodyIndex).filter((e) => e.place === 'surface').map((e) => e.key).sort((a, b) => rocks[b].frequency - rocks[a].frequency);
}

/** The kinds of the crew robot's lost parts, in the order of config_ROBOT_KINDS. */
function gameIntroFacts_lost(state: GameState): GameRobotKitKind[] {
  const robot = gameIntroFacts_robot(state);
  if (!robot) return [];
  const lost: GameRobotKitKind[] = [];
  for (let n = 0; n < MOST_PARTS; n++) {
    const part = gameRobotKit_isLost(robot, n) ? gameRobotKit_part({ species: 0, value: n, charge: 0 }) : undefined;
    if (part) lost.push(part.kind);
  }
  return lost.sort((a, b) => config_ROBOT_KINDS.indexOf(a) - config_ROBOT_KINDS.indexOf(b));
}
