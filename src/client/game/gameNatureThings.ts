// @file An ecosystem and the things that stand for it on a planet with crew: before its step it learns what the game did to them, after it they follow. Metal and glass eaters go for helmets.
import type { EcoState } from './ecoState';
import { ecoState_CAUSES, ecoState_MOST, ecoState_add, ecoState_crowded, ecoState_move } from './ecoState';
import { ecoActs_take } from './ecoActs';
import { gameCave_LAYER } from './gameCave';
import { gameConversation_holds } from './gameConversation';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_id } from './gameMaterials';
import type { GameNatureWeb } from './gameNature';
import { gameNatureActs_busy, gameNatureActs_show } from './gameNatureActs';
import { gameNaturePacks_follow } from './gameNaturePacks';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_damage } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_inSlot, gameState_moveTo, gameState_remove, gameState_spawn } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { lifeOpinion_copy, lifeOpinion_group } from './lifeOpinion';
import { lifePlace_spawn } from './lifePlace';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward, lifeWalk_ground, lifeWalk_hop } from './lifeWalk';
import { thingTypes_get, thingTypes_id, thingTypes_isGenerated } from './thingTypes';
import { worldBodyMap_SURFACE } from './worldBodyMap';

const TUNING = {
  /** An animal that eats iron or silicon, beside an astronaut with a helmet on: 1 in this many steps (2 s each) it bites the helmet, for this much. */
  helmetIn: 12,
  helmetBite: 1,
} as const;

/** An egg of the ecosystem never hatches by the clock (lifeBirth): it does when its young comes out there. */
const NEVER = 2 ** 40;
const EATEN = ecoState_CAUSES.indexOf('eaten');

/** The entered planet's species by their number in the ecosystem; who came from outside is found by its society. */
export function gameNatureThings_species(state: GameState, eco: EcoState): Map<number, LifeSpeciesDef> {
  const body = state.planet.bodyIndex;
  const out = new Map(state.species.filter((s) => s.home === body && s.nature !== undefined).map((s) => [s.nature!, s]));
  for (const { id, folk } of eco.species) {
    const people = folk && folk.kind !== 'native' ? state.species.find((s) => s.societies?.includes(folk.key >> 1)) : undefined;
    if (people) out.set(id, people);
  }
  return out;
}

function gameNatureThings_node(eco: EcoState, thing: GameStateThing): number {
  return thing.layer === gameCave_LAYER ? thing.cell + eco.place.cells : thing.cell;
}

/** What happened to its things since the last step: killed or gone, moved, held (it sleeps), woken; and those it does not know yet. */
export function gameNatureThings_before(state: GameState, web: GameNatureWeb): void {
  const { eco, things, serials } = web;
  const known = new Set<number>();
  for (let slot = 0; slot < eco.top; slot++) {
    if (!things[slot]) continue;
    if (eco.kind[slot] < 0 || eco.serial[slot] !== serials[slot]) continue; // another's place now: gameNatureThings_after removes the thing
    const thing = state.things.get(things[slot]);
    if (!thing || thing.health <= 0 || thing.body !== state.here) {
      things[slot] = 0;
      ecoActs_take(eco, slot);
      continue;
    }
    known.add(thing.id);
    if (thing.holder !== 0 && eco.egg[slot] && gameNatureThings_carried(state, eco, slot, thing)) continue;
    if (thing.holder !== 0 || thing.flight > 0 || thing.called < 0) {
      eco.asleep[slot] = Math.max(eco.asleep[slot], eco.step + 2);
      continue;
    }
    if (eco.asleep[slot] && !thing.asleep && !eco.egg[slot]) eco.asleep[slot] = 0;
    const node = gameNatureThings_node(eco, thing);
    // Where it cannot live (in the sea, in another cave) it still is where it was, for the ecosystem.
    if (node !== eco.node[slot] && eco.place.part[node] >= 0 && eco.place.part[node] === eco.place.part[eco.node[slot]]) ecoState_move(eco, slot, node);
  }
  gameNatureThings_adopt(state, web, known);
}

/** An egg, or a fruit of one of its plants (any other has no species: nothing comes out of it). */
function gameNatureThings_isYoung(thing: GameStateThing): boolean {
  const { key } = thingTypes_get(thing.type);
  return key === 'egg' || (key === 'fruit' && thing.species >= 100);
}

/** An egg or a fruit in someone's hands is, for the ecosystem, on a free cell beside them: there its young comes out. False when there is none where it can live (in a ship, in another cave, a plant with no room to root…): it waits. */
function gameNatureThings_carried(state: GameState, eco: EcoState, slot: number, egg: GameStateThing): boolean {
  const holder = state.things.get(egg.holder);
  if (!holder || holder.holder !== 0) return false;
  const { rooted } = eco.species[eco.kind[slot]];
  for (const cell of hexGrid_ring(state.grid, holder.cell, 1)) {
    const node = holder.layer === gameCave_LAYER ? cell + eco.place.cells : cell;
    if (cell === holder.cell || eco.place.part[node] < 0 || eco.place.part[node] !== eco.place.part[eco.node[slot]] || gameNatureThings_blocked(state, holder.layer, cell, 0)) continue;
    if (rooted && ecoState_crowded(eco, node)) continue;
    if (node !== eco.node[slot]) ecoState_move(eco, slot, node);
    eco.asleep[slot] = 0;
    return true;
  }
  return false;
}

/** Things of its species that no slot has: brought back home, or born since the ecosystem was written down. */
function gameNatureThings_adopt(state: GameState, web: GameNatureWeb, known: ReadonlySet<number>): void {
  const { eco, things, serials } = web;
  const linked = new Set<number>(known);
  for (let slot = 0; slot < eco.top; slot++) if (things[slot]) linked.add(things[slot]);
  const kinds = new Map([...gameNatureThings_species(state, eco)].map(([id, def]) => [def.index, id]));
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || thing.health <= 0 || linked.has(thing.id)) continue;
    const young = gameNatureThings_isYoung(thing);
    const index = young ? thing.species - 100 : thingTypes_isGenerated(thing.type) ? lifeOpinion_group(thing) - 100 : -1;
    const kind = kinds.get(index);
    if (kind === undefined) continue;
    const s = eco.species[kind];
    const node = gameNatureThings_node(eco, thing);
    if (thing.holder !== 0 || eco.place.part[node] !== s.part) continue;
    const slot = ecoState_add(eco, s.id, node, young);
    if (slot < 0) return;
    eco.gone -= s.units + eco.fed[slot];
    things[slot] = thing.id;
    serials[slot] = eco.serial[slot];
  }
}

/** The things follow: the dead go, the living hop to where they are, the new ones appear. */
export function gameNatureThings_after(state: GameState, web: GameNatureWeb): void {
  const { eco, things, serials } = web;
  const species = gameNatureThings_species(state, eco);
  for (let slot = 0; slot < ecoState_MOST; slot++) {
    if (slot >= eco.top && !things[slot]) continue;
    const alive = eco.kind[slot] >= 0;
    let thing = things[slot] ? state.things.get(things[slot]) : undefined;
    const def = alive ? species.get(eco.kind[slot]) : undefined;
    const isEgg = eco.egg[slot] === 1;
    const node = eco.node[slot];
    const layer = node >= eco.place.cells ? gameCave_LAYER : 1;
    const cell = layer === 1 ? node : node - eco.place.cells;
    // Seeds are not things (fruit is), nor who swims under the ice that never melts (it is ground).
    const shown = !!def && !(isEgg && def.tied && def.reproduction !== 'fruit') && !(eco.species[eco.kind[slot]].wet && layer === 1 && eco.place.body.map.surface[cell] === worldBodyMap_SURFACE.ice);
    let from = 0;
    if (thing && (!shown || serials[slot] !== eco.serial[slot] || gameNatureThings_isYoung(thing) !== isEgg)) {
      if (alive && serials[slot] === eco.serial[slot]) from = thing.id; // hatched: it keeps what its parents taught
      // An egg or a fruit in someone's hands goes too when it hatched, dried up or was eaten; not one taken to another CB.
      const over = gameNatureThings_isYoung(thing) && thing.body === state.here && (!alive || !isEgg || serials[slot] !== eco.serial[slot]);
      if (thing.holder === 0 || over) {
        if (from) lifeOpinion_copy(state, thing.pack || thing.id, state.header.nextId);
        if (serials[slot] !== eco.serial[slot] || !alive) gameNatureThings_body(state, thing, eco.fell[slot]);
        gameState_event(state, gameEvents_KIND.removed, thing.id);
        gameState_remove(state, thing.id);
      }
      thing = undefined;
    }
    if (!thing) things[slot] = 0;
    if (serials[slot] !== eco.serial[slot]) web.busy[slot] = -1;
    serials[slot] = eco.serial[slot];
    if (!shown || !def) continue;
    if (!thing) {
      const made = gameNatureThings_make(state, def, cell, layer, slot, isEgg);
      // Who cannot breathe there wears a suit.
      if (made && !isEgg && def.home !== state.planet.bodyIndex) made.species ||= eco.species[eco.kind[slot]].folk?.shelter ?? 0;
      if (made) things[slot] = made.id;
      if (made && !isEgg) made.asleep = eco.asleep[slot] ? 1 : 0;
      if (made && from) gameState_event(state, gameEvents_KIND.born, made.id, from);
      continue;
    }
    if (thing.holder !== 0 || thing.flight > 0 || thing.called < 0) continue;
    if (!isEgg) thing.asleep = eco.asleep[slot] ? 1 : 0;
    // Whoever is in a conversation stays, and who has just told something a while longer.
    if (def.intelligence === 3 && (state.header.tick < state.nature!.quiet || gameConversation_holds(state, thing))) continue;
    if ((thing.cell !== cell || thing.layer !== layer) && !gameNatureActs_busy(web, slot)) gameNatureThings_move(state, thing, def, cell, layer);
    if (!isEgg) gameNatureActs_show(state, web, slot, thing, def);
    if (!isEgg && !def.tied && !thing.asleep) gameNatureThings_helmet(state, eco, slot, thing);
  }
  gameNaturePacks_follow(state, web);
}

/** Whoever was not eaten leaves a body, only to be drawn: its matter is already on the ground (gameNatureGround). */
function gameNatureThings_body(state: GameState, thing: GameStateThing, cause: number): void {
  if (cause === EATEN || !thingTypes_isGenerated(thing.type)) return;
  gameState_event(state, gameEvents_KIND.body, thing.id, cause, lifeWalk_ground(state, thing, lifeRelations_species(state, thing), thing.cell));
}

function gameNatureThings_make(state: GameState, def: LifeSpeciesDef, cell: number, layer: number, slot: number, isEgg: boolean): GameStateThing | null {
  if (gameNatureThings_blocked(state, layer, cell, 0)) return null; // waits for its place
  if (isEgg) return gameState_spawn(state, thingTypes_id(def.reproduction === 'fruit' ? 'fruit' : 'egg'), cell, { layer, species: 100 + def.index, value: NEVER });
  const thing = lifePlace_spawn(state, def, cell, slot, layer);
  if (thing) thing.hunger = 0;
  return thing;
}

/** Something other than life stands there (they pass by each other). */
function gameNatureThings_blocked(state: GameState, layer: number, cell: number, except: number): boolean {
  if (!gameState_blocked(state, layer, cell, except)) return false;
  const there = gameState_at(state, layer, cell).map((id) => state.things.get(id)).filter((t) => t && t.id !== except && !thingTypes_get(t.type).standable);
  return there.length === 0 || there.some((t) => !thingTypes_isGenerated(t!.type));
}

function gameNatureThings_move(state: GameState, thing: GameStateThing, def: LifeSpeciesDef, cell: number, layer: number): void {
  if (gameNatureThings_blocked(state, layer, cell, thing.id)) return; // the ecosystem learns before its next step that it stayed
  thing.facing = lifeWalk_faceToward(state, thing, cell);
  if (thing.layer !== layer) gameState_moveTo(state, thing, cell, layer);
  thing.following = 0;
  lifeWalk_hop(state, thing, def, cell);
}

/** The helmet of an astronaut is an easy grab for who eats iron or silicon (user 2026-12). */
function gameNatureThings_helmet(state: GameState, eco: EcoState, slot: number, thing: GameStateThing): void {
  const { diet } = eco.species[eco.kind[slot]];
  if (!diet[gameMaterials_id('iron')] && !diet[gameMaterials_id('silicon')]) return;
  if (gameRandom_below(TUNING.helmetIn, state.header.seed, state.header.tick, thing.id + 5, gameRandom_PURPOSE.behavior) !== 0) return;
  for (const cell of hexGrid_ring(state.grid, thing.cell, 1)) for (const id of gameState_at(state, thing.layer, cell)) {
    const helmet = state.suits.get(id)?.helmetOn ? gameState_inSlot(state, id, gameState_SLOT.helmet) : undefined;
    if (!helmet) continue;
    thing.facing = lifeWalk_faceToward(state, thing, cell);
    gameState_event(state, gameEvents_KIND.eat, thing.id, helmet.type);
    gameRules_damage(state, helmet, TUNING.helmetBite, thing.id);
    const suit = state.suits.get(id);
    if (!suit || state.things.has(helmet.id)) return;
    suit.helmetOn = 0;
    return gameState_event(state, gameEvents_KIND.helmetOff, id);
  }
}
