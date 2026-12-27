// @file In and out of a human dome, and what it stores: levels of each material, all together up to its capacity.
//
// Going in with a material in hand stores it when all of it fits; anything else (a tank, a tool) stays in the hand. The
// stock is one thing per material held by the dome in gameState_SLOT.storage, its `value` = the level, so it is saved and
// sent like everything else. Domes of alien species are closed to the crew, and ruins (under half health) to everyone.
// Later (TASKS.md): walking about inside, under a see-through top.
import { config_DOME_CAPACITY } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { gameCast_ALIEN } from './gameCast';
import { gameCave_opening } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameLiquid_lavaAt } from './gameLiquid';
import { gameComposition_raw } from './gameComposition';
import { gameMaterials_id } from './gameMaterials';
import type { GameMaterialsKey } from './gameMaterials';
import { gameRules_removeThing } from './gameRules';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_groundAt, gameState_heldBy, gameState_inSlot, gameState_setHolder } from './gameState';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { thingTypes_get } from './thingTypes';

export function gameDome_is(thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'base';
}

/** A dome people can go into. */
export function gameDome_open(thing: GameStateThing): boolean {
  return gameDome_is(thing) && thing.species < gameCast_ALIEN && thing.health * 2 >= thingTypes_get(thing.type).maxHealth;
}

/** What a dome holds: each material and its level. */
export function gameDome_stock(state: GameState, dome: GameStateThing): [GameMaterialsKey, number][] {
  return gameState_heldBy(state, dome.id).filter((t) => t.slot === gameState_SLOT.storage).flatMap((t): [GameMaterialsKey, number][] => {
    const raw = gameComposition_raw(t);
    return raw ? [[raw[0], t.value]] : [];
  });
}

/** Stores a thing when it is a material and all of it fits. */
export function gameDome_store(state: GameState, astro: GameStateThing, dome: GameStateThing, thing: GameStateThing): boolean {
  const [material, level] = gameComposition_raw(thing) ?? [null, 0];
  if (!material || gameDome_stock(state, dome).reduce((sum, [, n]) => sum + n, level) > config_DOME_CAPACITY) return false;
  const same = gameState_heldBy(state, dome.id).find((t) => t.slot === gameState_SLOT.storage && gameComposition_raw(t)?.[0] === material);
  if (same) {
    same.value += level;
    gameRules_removeThing(state, thing.id);
  } else {
    gameState_setHolder(state, thing, dome.id, gameState_SLOT.storage, dome.cell);
    thing.value = level;
  }
  gameState_event(state, gameEvents_KIND.stock, astro.id, dome.id, gameMaterials_id(material));
  return true;
}

export function gameDome_enter(state: GameState, astro: GameStateThing, dome: GameStateThing): void {
  astro.goal = astro.cell + 1;
  gameState_setHolder(state, astro, dome.id, gameState_SLOT.aboard, dome.cell);
  gameState_event(state, gameEvents_KIND.board, astro.id, dome.id);
  for (const slot of [gameState_SLOT.left, gameState_SLOT.right]) {
    const held = gameState_inSlot(state, astro.id, slot);
    if (held) gameDome_store(state, astro, dome, held);
  }
}

/** A player inside: K goes out. */
export function gameDome_control(state: GameState, player: GameStatePlayer, astro: GameStateThing, dome: GameStateThing): void {
  if (player.keys & ~player.prevKeys & peerProtocol_KEY.rightHand) gameDome_leave(state, astro, dome);
}

/** Out onto the free cell beside the dome nearest to where it came in from; stays inside while there is none. */
export function gameDome_leave(state: GameState, astro: GameStateThing, dome: GameStateThing): void {
  const { footprint } = thingTypes_get(dome.type);
  const own = new Set(hexGrid_ring(state.grid, dome.cell, footprint));
  const from = astro.goal > 0 ? astro.goal - 1 : dome.cell;
  const cell = hexGrid_ring(state.grid, dome.cell, footprint + 2)
    .filter((c) => !own.has(c) && !gameState_blocked(state, dome.layer, c, astro.id) && !gameCave_opening(state, c) && !gameLiquid_lavaAt(state, dome.layer, c))
    .sort((a, b) => hexGrid_distance2(state.grid, a, from) - hexGrid_distance2(state.grid, b, from) || a - b)[0];
  if (cell === undefined) return;
  gameState_setHolder(state, astro, 0, 0, cell);
  astro.z = gameState_groundAt(state, astro.layer, cell, astro.id);
  astro.goal = 0;
  const suit = state.suits.get(astro.id);
  if (suit) Object.assign(suit, { view: 0, driftX: 0, driftY: 0, walkKeys: 0, ducking: 0, airTicks: 0 });
  gameState_event(state, gameEvents_KIND.leave, astro.id, dome.id);
}
