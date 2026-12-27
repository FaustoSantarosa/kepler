// @file The run's cast (decision 0025): every parametric model the story decided, as designs for the renderer and as a list per body (what stands where), shared by the game's placement and the story lab's model tab.
//
// Groups say whose model it is (thing.species of ships, domes, robots, dwellings): 0 the player crew, gameColony_GROUP
// for other human missions (variations of the crew's designs, gameVariations), gameCast_ALIEN + species index for an
// alien species (designs of its own, seeds from the story's `speciesAssets`). Must match renderAssets_ALIEN.
import type { GameState } from './gameState';
import { gameColony_ERA, gameColony_GROUP, gameColony_plan } from './gameColony';
import type { GameDifficultyRobot } from './gameDifficulty';
import { gameDifficulty_robotLeast } from './gameDifficulty';
import { gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';
import { gameVariations_run } from './gameVariations';
import type { GameVariationsAsk } from './gameVariations';

/** Group of an alien species' models: this + the species' index (renderAssets_ALIEN). */
export const gameCast_ALIEN = 100;
/** Group of whoever left records and has no robots in the run: this + its number in the history (renderAssets_GONE). */
export const gameCast_GONE = 10000;

/** The run's designs, for the renderer (RenderAssetsCast). */
export interface GameCastDesigns {
  crew: { ship: number; dome: number; robot: number; robotLeast: GameDifficultyRobot };
  ships: GameVariationsAsk[];
  domes: GameVariationsAsk[];
  robots: GameVariationsAsk[];
  species: { group: number; hue: number; sea: boolean; ship: number; dome: number; robot: number; dwelling: number }[];
}

/** One model on a body: its thing type key, group, who it belongs to, how many stand there. */
export interface GameCastModel {
  typeKey: string;
  group: number;
  who: string;
  count: number;
  /** Shown in the lab: why it is there or when it appears. */
  note: string;
}

/** The models of one body (planet or moon), each owner's together. */
export interface GameCastBody {
  body: number;
  models: GameCastModel[];
}

/** The designs the renderer builds the run's models from (all of them, every body). */
export function gameCast_designs(state: GameState): GameCastDesigns {
  const game = gameStoryPlan_of(state).game;
  const variations = gameVariations_run(state);
  return {
    crew: { ship: gameStoryPlan_num(game, 'crewShipSeed') || 1, dome: gameStoryPlan_num(game, 'crewDomeSeed') || 1, robot: gameStoryPlan_num(game, 'crewRobotSeed') || 1, robotLeast: gameDifficulty_robotLeast(state.header.difficulty) },
    ships: variations.ships,
    domes: variations.domes,
    robots: variations.robots,
    species: state.species
      .filter((s) => s.intelligence >= 2)
      .map((s) => ({
        group: gameCast_ALIEN + s.index, hue: s.look.hue, sea: s.habitat === 'sea',
        ship: s.assets.shipSeed, dome: s.assets.domeSeed, robot: s.assets.robotSeed, dwelling: s.assets.dwellingSeed,
      })),
  };
}

/** Every body's models, in system order (bodies with none left out). */
export function gameCast_bodies(state: GameState): GameCastBody[] {
  const plan = gameColony_plan(state);
  const game = gameStoryPlan_of(state).game;
  const byBody = new Map<number, GameCastModel[]>();
  const gameCast_add = (body: number, typeKey: string, group: number, who: string, note = '', count = 1) => {
    if (body < 0 || count <= 0) return;
    const list = byBody.get(body) ?? [];
    list.push({ typeKey, group, who, count, note });
    byBody.set(body, list);
  };
  const landing = state.system.landing;
  gameCast_add(landing, 'ship', 0, 'crew');
  gameCast_add(landing, 'robot', 0, 'crew');
  gameCast_add(landing, 'base', 0, 'crew', 'built later by the robot');
  if (plan.era !== gameColony_ERA.before) {
    const body = plan.colonyBody - 1;
    const who = plan.era === gameColony_ERA.during ? 'colony' : 'ruined colony';
    gameCast_add(body, 'base', gameColony_GROUP.colony, who);
    if (gameStoryPlan_num(game, 'colonyShip') !== 0) gameCast_add(body, 'otherShip', gameColony_GROUP.colony, who);
    gameCast_add(body, 'otherRobot', gameColony_GROUP.colony, who);
  }
  for (const crew of plan.crews) {
    const who = `stranded crew ${crew.group - gameColony_GROUP.otherCrew + 1}`;
    gameCast_add(crew.body - 1, 'otherShip', crew.group, who, `${crew.ago} min stranded`);
    gameCast_add(crew.body - 1, 'otherRobot', crew.group, who);
    if (crew.dome) gameCast_add(crew.body - 1, 'base', crew.group, who);
  }
  if (plan.newCrewMinute > 0) {
    const note = `lands at minute ${plan.newCrewMinute}`;
    gameCast_add(landing, 'otherShip', gameColony_GROUP.newCrew, 'new crew', note);
    gameCast_add(landing, 'otherRobot', gameColony_GROUP.newCrew, 'new crew', note);
    gameCast_add(landing, 'base', gameColony_GROUP.newCrew, 'new crew', 'built later by their robot');
  }
  for (const s of state.species) {
    const group = gameCast_ALIEN + s.index;
    gameCast_add(s.home, s.typeKey, 0, s.name, 'home');
    if (s.assets.dwellingSeed) gameCast_add(s.home, 'dwelling', group, s.name, '', s.assets.dwellingCount);
    if (s.assets.robotSeed) gameCast_add(s.home, 'otherRobot', group, s.name);
    s.visits.forEach((body, i) => {
      gameCast_add(body, s.typeKey, 0, s.name, s.suited[i] ? 'visitor, suited' : 'visitor');
      if (s.assets.shipSeed) gameCast_add(body, 'otherShip', group, s.name, 'visitor');
      if (s.outposts.includes(body)) gameCast_add(body, 'base', group, s.name, 'off-planet dome');
    });
  }
  return [...byBody.entries()].sort((a, b) => a[0] - b[0]).map(([body, models]) => ({ body, models }));
}
