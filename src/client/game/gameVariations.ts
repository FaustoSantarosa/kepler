// @file The missions' timeline and the variations it gives (decision 0026), from the story: when each human mission left home, which design it varies from, by how much.
//
// Every other human mission in the solar system (the colony, stranded crews, a new crew that lands later) left home
// some years before or after the player crew (departure, signed: - earlier, + later; the crew is 0). Its ship and dome
// are variations of the design that left closest in time to it. Missions are worked out from the crew outward (smaller
// |departure| first), so each one's closest is always on the crew's side or the crew itself: designs change step by
// step along the timeline, and a mission that left between two others looks like a hybrid of them. Missions that left
// close together look alike: the degree (how many parameters differ) grows with the years between a mission and its base.
// Departures and variation dice come from the story (assets stage: colonyGap, crewGap, newCrewGap and the missions'
// asset dice). Integers only, never stored; drawing applies the variations (renderVariation).
import type { GameState } from './gameState';
import type { StoryTypesEntity } from '../story/storyTypes';
import { gameColony_ERA, gameColony_GROUP, gameColony_plan } from './gameColony';
import { gameStoryPlan_all, gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';

/** One variation: which one (the mission's group), the group it varies from (0 = the crew's design), its degree and dice seed. */
export interface GameVariationsAsk {
  group: number;
  base: number;
  degree: number;
  seed: number;
}

/** A human mission on the timeline. */
export interface GameVariationsMission {
  group: number;
  /** Years it left home after the player crew (negative: before). */
  departure: number;
  /** The mission whose design it varies (0 = the crew), and the years between their departures. */
  base: number;
  years: number;
  /** Variation dice per model (story asset facts; 0 = the mission has none of that model, its design still varies). */
  seeds: { ship: number; dome: number; robot: number };
}

export const gameVariations_TUNING = {
  /** Parameters that differ per year between departures, as a fraction: ships have 80–140 that matter, domes about 15, robots a few. */
  shipDegreePerYear: [3, 4] as const,
  domeDegreePerYear: [1, 4] as const,
  robotDegreePerYear: [1, 4] as const,
} as const;

/** Every other human mission this run can show, in the order their designs are worked out (closest to the crew first). */
export function gameVariations_missions(state: GameState): GameVariationsMission[] {
  const plan = gameColony_plan(state);
  const run = gameStoryPlan_of(state);
  const game = run.game;
  const gameVariations_seeds = (e: StoryTypesEntity, ship: string, dome: string, robot: string) => ({
    ship: gameStoryPlan_num(e, ship), dome: gameStoryPlan_num(e, dome), robot: gameStoryPlan_num(e, robot),
  });
  const placed: Omit<GameVariationsMission, 'base' | 'years'>[] = [];
  if (plan.era !== gameColony_ERA.before) {
    placed.push({ group: gameColony_GROUP.colony, departure: gameStoryPlan_num(game, 'colonyDeparture'), seeds: gameVariations_seeds(game, 'colonyShipVariant', 'colonyDomeVariant', 'colonyRobotVariant') });
  }
  gameStoryPlan_all(run, 'crew').forEach((crew, i) => {
    placed.push({ group: plan.crews[i].group, departure: gameStoryPlan_num(crew, 'departure'), seeds: gameVariations_seeds(crew, 'shipVariant', 'domeVariant', 'robotVariant') });
  });
  if (plan.newCrewMinute > 0) {
    placed.push({ group: gameColony_GROUP.newCrew, departure: gameStoryPlan_num(game, 'newCrewDeparture'), seeds: gameVariations_seeds(game, 'newCrewShipVariant', 'newCrewDomeVariant', 'newCrewRobotVariant') });
  }
  placed.sort((a, b) => Math.abs(a.departure) - Math.abs(b.departure) || a.group - b.group);
  const done: { group: number; departure: number }[] = [{ group: 0, departure: 0 }];
  return placed.map((m) => {
    // The closest departure among the designs already worked out; on a tie, the one nearer the crew (listed first).
    const base = done.reduce((best, d) => (Math.abs(d.departure - m.departure) < Math.abs(best.departure - m.departure) ? d : best));
    done.push(m);
    return { ...m, base: base.group, years: Math.abs(m.departure - base.departure) };
  });
}

/** The variations for the renderer: one per mission and model, in timeline order (a mission without a dome still has its design, for the missions that vary from it). */
export function gameVariations_run(state: GameState): { ships: GameVariationsAsk[]; domes: GameVariationsAsk[]; robots: GameVariationsAsk[] } {
  const T = gameVariations_TUNING;
  const missions = gameVariations_missions(state);
  const gameVariations_asks = (model: 'ship' | 'dome' | 'robot', perYear: readonly [number, number]) => missions.map((m) => ({
    group: m.group, base: m.base,
    degree: Math.floor((m.years * perYear[0] + Math.floor(perYear[1] / 2)) / perYear[1]), // rounded
    seed: m.seeds[model] || (m.group * 7919 + m.departure + 100) >>> 0, // a mission with none of the model still varies its design
  }));
  return { ships: gameVariations_asks('ship', T.shipDegreePerYear), domes: gameVariations_asks('dome', T.domeDegreePerYear), robots: gameVariations_asks('robot', T.robotDegreePerYear) };
}
