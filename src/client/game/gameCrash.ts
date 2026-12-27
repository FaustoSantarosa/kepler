// @file Arrival: the ship landed or crashed, and how badly (the story's `crash` die; difficulty raises both, gameDifficulty). Also how scarce things are.
//
// Severity 0 = landed. 1..3 = crashed: more broken in the ship, fewer and scattered supplies, broken suit instruments, damaged comm
// devices (emit and receive never both broken), hurt astronauts. On test and low difficulty no instrument or comm device breaks.
// The ship's systems (gameShipDevices) can start broken even after a clean landing: chance by difficulty, more per severity;
// the reactor almost always (gameShipDevices_START).
import type { GameState } from './gameState';
import { gameState_SLOT, gameState_inSlot, gameState_moveTo } from './gameState';
import { gameCrew_list } from './gameCrew';
import { gameDifficulty_clamp, gameDifficulty_isLow } from './gameDifficulty';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { gameShipDevices_start } from './gameShipDevices';
import { gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';
import { gameView_GPS, gameView_TRANSLATOR } from './gameView';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Percent chance a crew member's translator is broken on arrival (plus 15 per crash severity). */
const gameCrash_TRANSLATOR_BROKEN = 20;

/** Percent of the normal amount of useful loose things (food, batteries, copper…) for a difficulty. */
export function gameCrash_scarcity(difficulty: number): number {
  return Math.max(30, 120 - gameDifficulty_clamp(difficulty) * 10);
}

/** Applies the story's landing (arrival stage `crash`: landed, or crashed with severity 1..3). Call after the things and astronauts are placed. */
export function gameCrash_arrive(state: GameState): void {
  const seed = state.header.seed;
  const difficulty = gameDifficulty_clamp(state.header.difficulty);
  const low = gameDifficulty_isLow(state);
  let n = 0;
  const gameCrash_roll = (max: number) => gameRandom_below(max, seed, 0, 900000 + ++n, gameRandom_PURPOSE.crash);

  const severity = Math.max(0, Math.min(3, gameStoryPlan_num(gameStoryPlan_of(state).game, 'crashSeverity')));
  const crashed = severity > 0;
  const ship = [...state.things.values()].find((t) => thingTypes_get(t.type).key === 'ship');
  if (ship) gameShipDevices_start(state, ship, difficulty, severity, 2); // own random stream: other arrival rolls stay put
  if (!crashed) return;
  state.header.crashSeverity = severity;

  // Supplies: lose one tank per severity level, scatter the rest farther away.
  const tankType = thingTypes_id('tank');
  const loose = [...state.things.values()].filter((t) => t.holder === 0 && ship && t.type !== ship.type && hexGrid_ring(state.grid, ship.cell, 4).includes(t.cell));
  let tanksToLose = severity;
  for (const thing of loose) {
    if (thing.type === tankType && tanksToLose > 0) {
      tanksToLose--;
      gameRules_removeThing(state, thing.id);
      continue;
    }
    if (!ship) continue;
    const far = hexGrid_ring(state.grid, ship.cell, 4 + severity * 3);
    const cell = far[gameCrash_roll(far.length)];
    if (thingTypes_get(thing.type).key !== 'robot') gameState_moveTo(state, thing, cell); // the robot stays at its side of the door
  }

  for (const astro of gameCrew_list(state)) {
    const suit = state.suits.get(astro.id);
    if (!suit) continue;
    astro.health = Math.max(5, astro.health - severity * 2);
    // Bit 2 (an oxygen sensor) is no more: its roll is kept so the rolls after it stay put.
    for (let bit = 0; bit < 4; bit++) if (gameCrash_roll(100) < severity * 15 && bit !== 2 && !low) suit.instruments |= 1 << bit;
    // The translator (comm device) can be broken even after a clean landing; own random stream, so other rolls stay put.
    if (!low && gameRandom_below(100, state.header.seed, 1, astro.id, gameRandom_PURPOSE.crash) < gameCrash_TRANSLATOR_BROKEN + severity * 15) {
      suit.instruments |= gameView_TRANSLATOR;
    }
    // The GPS (the HUD map's sensor): broken only by a crash, on its own random stream too.
    if (!low && gameRandom_below(100, state.header.seed, 2, astro.id, gameRandom_PURPOSE.crash) < severity * 15) suit.instruments |= gameView_GPS;
    const helmet = gameState_inSlot(state, astro.id, gameState_SLOT.helmet);
    if (helmet && gameCrash_roll(100) < severity * 25 && !low) {
      // Damage emit or receive, never both to zero.
      let emit = helmet.value & 15;
      let receive = (helmet.value >> 4) & 15;
      if (gameCrash_roll(2) === 0) emit = gameCrash_roll(emit + 1);
      else receive = gameCrash_roll(receive + 1);
      if (emit === 0 && receive === 0) receive = 1 + gameCrash_roll(5);
      helmet.value = emit + receive * 16;
    }
  }
  state.events = []; // arrival damage is the starting state, not news
}
