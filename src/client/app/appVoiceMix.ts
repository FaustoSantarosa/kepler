// @file Decides how one crew member's voice sounds to this listener, from the game state copy every browser has.
//
// Both helmets on  -> the comm devices: no range; the speaker's emit health and the listener's receive health
//                     (helmet value: emit = low 4 bits, receive = next 4 bits, 15 = perfect, 0 = broken)
//                     give distortion, a broken one gives silence; interference jitters it.
// Either helmet off -> no radio between them: plain voice, heard only nearby (full within 3 cells, silent at 10).
// No flight (waiting room) or an astronaut missing from the state -> plain voice, full volume.
// Interference comes from the planet (its core, 0-3) plus a weather storm or blizzard near a crew member (+1, gameWeather), scaled to 0..1; none in open space.
// Plain voice never crosses a ship hull or reaches another planet (parked astronauts).
import type { GameState, GameStateThing } from '../game/gameState';
import { gameShip_isAboard } from '../game/gameShip';
import { gameState_SLOT, gameState_inSlot, gameState_playerThing } from '../game/gameState';
import { gameStory_interference } from '../game/gameStory';
import type { VoiceEffectsParams } from '../net/voiceEffects';

export const appVoiceMix_NEAR_CELLS = 3;
export const appVoiceMix_FAR_CELLS = 10;
const HEALTH_MAX = 15;
/** Strongest world interference (planet core 3 + storm 1): heard as level 1. */
const INTERFERENCE_MAX = 4;

export const appVoiceMix_PLAIN: VoiceEffectsParams = { volume: 1, damage: 0, interference: 0 };

/** `extra` is a level (0..1) added on top of the world's, from appVoice_setInterference. */
export function appVoiceMix_params(state: GameState | null, listenerId: string, speakerId: string, extra: number): VoiceEffectsParams {
  if (!state) return appVoiceMix_PLAIN;
  const listener = gameState_playerThing(state, listenerId);
  const speaker = gameState_playerThing(state, speakerId);
  if (!listener || !speaker) return appVoiceMix_PLAIN;

  if (appVoiceMix_helmetOn(state, listener) && appVoiceMix_helmetOn(state, speaker)) {
    const emit = appVoiceMix_health(state, speaker, 0);
    const receive = appVoiceMix_health(state, listener, 4);
    if (emit === 0 || receive === 0) return { volume: 0, damage: 0, interference: 0 };
    const interference = Math.min(1, extra + appVoiceMix_worldInterference(state, listener));
    return { volume: 1, damage: 1 - (emit * receive) / (HEALTH_MAX * HEALTH_MAX), interference };
  }
  return { volume: appVoiceMix_nearVolume(state, listener, speaker), damage: 0, interference: 0 };
}

/** World interference where the listener is (0..1): none aboard the ship once it flies in space. */
export function appVoiceMix_worldInterference(state: GameState, listener: GameStateThing): number {
  if (state.header.shipMode !== 0 && gameShip_isAboard(state, listener)) return 0;
  return Math.min(1, gameStory_interference(state) / INTERFERENCE_MAX);
}

function appVoiceMix_helmetOn(state: GameState, astronaut: GameStateThing): boolean {
  return (state.suits.get(astronaut.id)?.helmetOn ?? 0) !== 0;
}

/** One side of the comm device in the helmet slot (0 when there is no helmet there). */
function appVoiceMix_health(state: GameState, astronaut: GameStateThing, shift: number): number {
  const helmet = gameState_inSlot(state, astronaut.id, gameState_SLOT.helmet);
  return helmet ? (helmet.value >> shift) & HEALTH_MAX : 0;
}

function appVoiceMix_nearVolume(state: GameState, a: GameStateThing, b: GameStateThing): number {
  if (a.holder !== 0 || b.holder !== 0) return a.holder === b.holder ? 1 : 0; // in a ship: heard only in the same one
  if (a.body !== b.body || a.layer !== b.layer) return 0;
  const cells = appVoiceMix_cellsApart(state, a.cell, b.cell);
  if (cells <= appVoiceMix_NEAR_CELLS) return 1;
  if (cells >= appVoiceMix_FAR_CELLS) return 0;
  return (appVoiceMix_FAR_CELLS - cells) / (appVoiceMix_FAR_CELLS - appVoiceMix_NEAR_CELLS);
}

let stepCache: { grid: GameState['grid']; step: number } | null = null;

/** Approximate number of cells between two cells (straight line / one cell's spacing). Floats are fine: sound only. */
export function appVoiceMix_cellsApart(state: GameState, a: number, b: number): number {
  if (a === b) return 0;
  if (stepCache?.grid !== state.grid) {
    // Average neighbor spacing of a hexagon (cells 0-11 are the pentagons, packed tighter).
    const grid = state.grid;
    const cell = grid.cellCount - 1;
    let sum = 0;
    for (let k = 0; k < grid.neighborCount[cell]; k++) sum += appVoiceMix_straight(state, cell, grid.neighbors[cell * 6 + k]);
    stepCache = { grid, step: Math.max(1, sum / Math.max(1, grid.neighborCount[cell])) };
  }
  return appVoiceMix_straight(state, a, b) / stepCache.step;
}

function appVoiceMix_straight(state: GameState, a: number, b: number): number {
  const p = state.grid.positions;
  return Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]);
}
