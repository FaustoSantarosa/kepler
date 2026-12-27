// @file Weapons, old and of science fiction (user 2026-12-27, decision 0126): how far each reaches, who of a people carries one and which, and what a blow with one does. Damage: thingTypes `hitDamage`.
//
// A staff is magic: it never hurts. Whoever it touches is healed and thinks better of whoever holds it. A blaster and a
// lance reach farther than the cell in front. In the hands of a people a weapon only adds a little to the bite: they
// strike three times a second.
import { gameBoss_TUNING, gameBoss_is } from './gameBoss';
import { gameClue_weapons } from './gameClue';
import { gameCrew_is } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameHands_hit } from './gameHands';
import { gamePast_chronicle } from './gamePast';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobotKit_isRobot } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_event, gameState_inSlot, gameState_spawn } from './gameState';
import { hexGrid_closestSlot } from './hexGrid';
import { lifeOpinion_change, lifeOpinion_group } from './lifeOpinion';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_get, thingTypes_id, thingTypes_isGenerated } from './thingTypes';

export type GameWeaponsKey = 'axe' | 'sword' | 'lance' | 'blaster' | 'saber' | 'staff';

/** Cells each reaches. */
const REACH: Record<GameWeaponsKey, number> = { axe: 1, sword: 1, lance: 2, blaster: 6, saber: 1, staff: 3 };

/** What a robot can make: not the staff, which nobody knows how to. */
export const gameWeapons_MADE: readonly GameWeaponsKey[] = ['axe', 'sword', 'lance', 'blaster', 'saber'];

export const gameWeapons_TUNING = {
  /** One in this many of a people carries one (its boss always). */
  armed: 3,
  /** What one adds to a creature's bite. */
  bite: 1,
  /** A creature strikes with it once in this many ticks (its bare bite: whenever it can). */
  every: 40,
  /** What a staff gives back, and how much better its touch makes one think. */
  heals: 3,
  charms: 1,
} as const;

/** What kind of weapon a thing is; undefined = none. */
export function gameWeapons_key(thing: GameStateThing | undefined): GameWeaponsKey | undefined {
  const key = thing && thingTypes_get(thing.type).key;
  return key && key in REACH ? (key as GameWeaponsKey) : undefined;
}

/** A new one of a people may come armed. */
export function gameWeapons_arm(state: GameState, species: LifeSpeciesDef, thing: GameStateThing): void {
  if (!species.societies?.length) return;
  const gameWeapons_roll = (n: number, salt: number): number => gameRandom_below(n, state.header.seed, thing.id, salt, gameRandom_PURPOSE.species);
  if (!gameBoss_is(thing) && gameWeapons_roll(gameWeapons_TUNING.armed, 801) !== 0) return;
  const people = gamePast_chronicle(state.system, state.past).entities.find((e) => species.societies!.includes(e.id));
  if (!people) return;
  const list = gameClue_weapons(people.facts);
  gameState_spawn(state, thingTypes_id(list[gameWeapons_roll(list.length, 802)]), thing.cell, { holder: thing.id, slot: gameState_SLOT.left, layer: thing.layer, body: thing.body, prevOwner: thing.id });
}

/** The weapon a creature holds. */
export function gameWeapons_held(state: GameState, thing: GameStateThing): GameStateThing | undefined {
  if (thingTypes_get(thing.type).intelligence < 3) return undefined;
  const held = gameState_inSlot(state, thing.id, gameState_SLOT.left);
  return gameWeapons_key(held) ? held : undefined;
}

/** How far a creature strikes (cells): 1 with its bite. */
export function gameWeapons_reach(state: GameState, thing: GameStateThing): number {
  const key = gameWeapons_key(gameWeapons_held(state, thing));
  return key && key !== 'staff' ? REACH[key] : 1;
}

/** A creature strikes: its bite, and every so often what it holds, alone from afar (`far`: not beside its target). `every`: ticks between its acts. */
export function gameWeapons_strike(state: GameState, thing: GameStateThing, target: GameStateThing, bite: number, far: boolean, every: number): void {
  const armed = (state.header.tick + thing.id) % gameWeapons_TUNING.every < every;
  if (far && !armed) return;
  const held = armed ? gameWeapons_held(state, thing) : undefined;
  if (gameWeapons_key(held) === 'blaster') gameState_event(state, gameEvents_KIND.shot, thing.id, target.id);
  const more = (held && gameWeapons_key(held) !== 'staff' ? gameWeapons_TUNING.bite : 0) + (armed && gameBoss_is(thing) ? gameBoss_TUNING.bite : 0);
  gameHands_hit(state, thing, target, bite + more);
}

/** Whoever a player would strike with this weapon: the first one alive ahead, as far as it reaches, with nothing tall between. A staff is for the crew too. */
export function gameWeapons_target(state: GameState, astro: GameStateThing, held: GameStateThing | undefined): GameStateThing | undefined {
  const key = gameWeapons_key(held);
  if (!key) return undefined;
  let { cell } = astro;
  let { parity } = astro;
  for (let i = 0; i < REACH[key]; i++) {
    cell = state.grid.neighbors[cell * 6 + hexGrid_closestSlot(state.grid, cell, astro.facing, parity)];
    parity ^= 1;
    if (cell < 0) return undefined;
    let wall = false;
    for (const id of gameState_at(state, astro.layer, cell)) {
      const thing = state.things.get(id);
      if (!thing || thing.id === astro.id || thing.health <= 0) continue;
      const type = thingTypes_get(thing.type);
      if (gameWeapons_isBeing(thing) && (key === 'staff' || !gameCrew_is(thing))) return thing;
      wall ||= !type.standable;
    }
    if (wall) return undefined;
  }
  return undefined;
}

function gameWeapons_isBeing(thing: GameStateThing): boolean {
  const type = thingTypes_get(thing.type);
  return type.key === 'astronaut' || type.key === 'otherRobot' || (thingTypes_isGenerated(thing.type) && !type.tied);
}

/** A blow by a player with what is in hand (any thing); `least`: damage at least. */
export function gameWeapons_blow(state: GameState, astro: GameStateThing, target: GameStateThing, held: GameStateThing, least: number): void {
  const key = gameWeapons_key(held);
  if (key === 'staff') return gameWeapons_heal(state, astro, target);
  if (key === 'blaster') gameState_event(state, gameEvents_KIND.shot, astro.id, target.id);
  gameHands_hit(state, astro, target, Math.max(least, thingTypes_get(held.type).hitDamage));
}

function gameWeapons_heal(state: GameState, astro: GameStateThing, target: GameStateThing): void {
  gameState_event(state, gameEvents_KIND.magic, astro.id, target.id);
  if (gameRobotKit_isRobot(target)) return;
  const { maxHealth } = thingTypes_get(target.type);
  if (target.health > 0) target.health = Math.max(target.health, Math.min(maxHealth, target.health + gameWeapons_TUNING.heals));
  if (!gameCrew_is(target)) lifeOpinion_change(state, target, lifeOpinion_group(astro), gameWeapons_TUNING.charms);
}
