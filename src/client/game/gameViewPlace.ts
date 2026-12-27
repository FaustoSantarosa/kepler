// @file The ships and domes with players of the crew in them, for the HUD: whose they are, who is inside and who is the captain. Robots and NPC mates alone in one do not count.
import { gameCast_ALIEN } from './gameCast';
import { gameColony_GROUP } from './gameColony';
import { gameCrew_isPlayer, gameCrew_mates } from './gameCrew';
import { gameDome_is } from './gameDome';
import { gamePast_chronicle } from './gamePast';
import { gameShipBond_aboard } from './gameShipBond';
import { gameShipPilot_of } from './gameShipPilot';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';
import { gameStoryPlan_all, gameStoryPlan_num, gameStoryPlan_of, gameStoryPlan_text } from './gameStoryPlan';

export interface GameViewPlace {
  /** The ship's or dome's thing id. */
  id: number;
  kind: 'ship' | 'dome';
  /** The crew's own (their ship, a dome of theirs). */
  own: boolean;
  /** The name of the mission it belongs to ('' = it has none, or it is an alien people's). */
  mission: string;
  /** Things inside: the captain first, then players, then the rest. A dome has no captain, only a first player. */
  members: number[];
  /** Aliens that came along (gameShipBond). */
  aliens: number[];
}

/** Whether someone is inside for the HUD: `lead` ticks before they are through the door. */
function gameViewPlace_inside(state: GameState, thing: GameStateThing, lead: number): boolean {
  if (thing.holder === 0 || thing.slot !== gameState_SLOT.aboard) return false;
  return (state.suits.get(thing.id)?.passage ?? 0) <= lead && -Math.min(0, thing.called) <= lead;
}

export function gameViewPlace_list(state: GameState, lead: number): GameViewPlace[] {
  const inside = new Map<number, number[]>();
  for (const mate of gameCrew_mates(state)) if (gameViewPlace_inside(state, mate, lead)) inside.set(mate.holder, [...(inside.get(mate.holder) ?? []), mate.id]);
  const list: GameViewPlace[] = [];
  for (const [id, members] of inside) {
    const thing = state.things.get(id);
    if (!thing || !members.some((m) => gameCrew_isPlayer(state, m))) continue;
    const dome = gameDome_is(thing);
    const captain = dome ? 0 : (gameShipPilot_of(state, thing)?.thingId ?? 0);
    const gameViewPlace_rank = (m: number) => (m === captain ? 0 : gameCrew_isPlayer(state, m) ? 1 : 2);
    // The captain may still be in the door: then whoever is through it first.
    list.push({ id, kind: dome ? 'dome' : 'ship', own: thing.species === 0, mission: gameViewPlace_mission(state, thing.species), members: [...members].sort((a, b) => gameViewPlace_rank(a) - gameViewPlace_rank(b)), aliens: gameShipBond_aboard(state, thing).filter((t) => gameViewPlace_inside(state, t, lead)).map((t) => t.id) });
  }
  return list;
}

/** A human mission's name by its group (thing.species): the crew's as they typed it, the others' from the history. */
function gameViewPlace_mission(state: GameState, group: number): string {
  if (group === 0) return state.crewName;
  if (group >= gameCast_ALIEN) return '';
  const run = gameStoryPlan_of(state);
  const crew = gameStoryPlan_all(run, 'crew').find((e) => gameColony_GROUP.otherCrew + gameStoryPlan_num(e, 'index') === group);
  const who = group === gameColony_GROUP.colony ? run.game.facts.colonyMission : crew?.facts.chronicle;
  return gameStoryPlan_text(gamePast_chronicle(state.system, state.past).entities.find((e) => e.id === who), 'name');
}
