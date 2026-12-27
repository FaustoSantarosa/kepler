// @file What an ecosystem's individuals do, on the things that stand for them: the act and what came of it (for whoever draws them), how hungry they are, how high a flyer is, and time to finish a meal or a birth before walking on.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { ecoDeed_ACTS, ecoDeed_DONE } from './ecoDeed';
import { ecoRules_CONFIG } from './ecoRules';
import { gameEvents_KIND } from './gameEvents';
import type { GameNatureWeb } from './gameNature';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { lifeMind_ACTION } from './lifeMind';
import { lifePlace_hoverZ } from './lifePlace';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward, lifeWalk_ground } from './lifeWalk';

/** Steps one stays where it is after something (the one it did it in not counted): a meal, leaving what it cannot use, both at once (fed by its pack meanwhile), a birth. */
const STAYS = { ate: 1, left: 1, both: 3, bred: 1 } as const;
/** Acts nothing holds back. */
const URGENT = new Set(['flee', 'stand', 'swim', 'ashore'].map((name) => (ecoDeed_ACTS as readonly string[]).indexOf(name)));
/** Acts done in a dash: the hop takes half of the step. */
const DASHES = new Set(['flee', 'stand', 'eat', 'join'].map((name) => (ecoDeed_ACTS as readonly string[]).indexOf(name)));

/** The act of a thing kept by an ecosystem, -1 = none (its own mind reacts to someone, or it is not of one). */
export function gameNatureActs_of(thing: Pick<GameStateThing, 'action'>): number {
  return thing.action >= lifeMind_ACTION.nature ? thing.action - lifeMind_ACTION.nature : -1;
}

/** Seconds its hops take, for drawing; 0 = the ecosystem does not move it now. */
export function gameNatureActs_pace(thing: Pick<GameStateThing, 'action'>): number {
  const act = gameNatureActs_of(thing);
  if (act < 0) return 0;
  const step = ecoRules_CONFIG.time.stepTicks / config_TICK_RATE_HZ;
  return DASHES.has(act) ? step / 2 : step;
}

/** Whether it is still busy with what it did a step or two ago, so it stays (the ecosystem learns so before its next step). */
export function gameNatureActs_busy(web: GameNatureWeb, slot: number): boolean {
  const { eco, busy } = web;
  return busy[slot] >= eco.step && !URGENT.has(eco.act[slot]);
}

/** After it moved: its act, its state and what came of it. */
export function gameNatureActs_show(state: GameState, web: GameNatureWeb, slot: number, thing: GameStateThing, def: LifeSpeciesDef): void {
  const { eco, busy } = web;
  const done = eco.done[slot];
  const s = eco.species[eco.kind[slot]];
  if (!s.rooted) {
    // In tens: every change is sent to the guests.
    thing.hunger = 100 - Math.max(0, Math.min(100, Math.ceil((eco.energy[slot] * 10) / s.stomach) * 10));
    if (!gameNatureActs_busy(web, slot)) {
      thing.action = lifeMind_ACTION.nature + eco.act[slot];
      thing.target = 0;
    }
    const stays = done & ecoDeed_DONE.ate ? (done & ecoDeed_DONE.left ? STAYS.both : STAYS.ate) : done & ecoDeed_DONE.left ? STAYS.left : done & ecoDeed_DONE.bred ? STAYS.bred : 0;
    if (stays) busy[slot] = eco.step + stays;
    const aim = eco.aim[slot];
    if (done && aim >= 0 && aim % eco.place.cells !== thing.cell) thing.facing = lifeWalk_faceToward(state, thing, aim % eco.place.cells);
    if (def.habitat === 'air') gameNatureActs_fly(state, web, slot, thing, def);
  }
  if (done) gameState_event(state, gameEvents_KIND.deed, thing.id, done);
}

/** A flyer comes down to sleep, eat and have its young, and goes up again. */
function gameNatureActs_fly(state: GameState, web: GameNatureWeb, slot: number, thing: GameStateThing, def: LifeSpeciesDef): void {
  const ground = lifeWalk_ground(state, thing, def, thing.cell);
  thing.z = thing.asleep || gameNatureActs_busy(web, slot) ? ground : lifePlace_hoverZ(state, thing, ground);
}
