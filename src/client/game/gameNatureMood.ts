// @file How the nearest animal of an ecosystem is, in words, for the test readout (?info): what it does, its wellbeing, its food, its pack and what it thinks of the crew.
import { ecoDeed_ACTS } from './ecoDeed';
import { ecoEase_of } from './ecoEase';
import { ecoVariant_of } from './ecoVariant';
import { gameNatureActs_of } from './gameNatureActs';
import type { GameState, GameStateThing } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import { lifeOpinion_get, lifeOpinion_group } from './lifeOpinion';

export function gameNatureMood_nearest(state: GameState, from: GameStateThing): string {
  const web = state.nature?.live.get(state.planet.bodyIndex);
  if (!web || from.body !== state.here) return '';
  const { eco, things } = web;
  let [best, least] = [-1, Infinity];
  for (let slot = 0; slot < eco.top; slot++) {
    const thing = things[slot] && eco.kind[slot] >= 0 && !eco.egg[slot] ? state.things.get(things[slot]) : undefined;
    if (!thing || thing.layer !== from.layer || eco.species[eco.kind[slot]].rooted) continue;
    const far = hexGrid_distance2(state.grid, thing.cell, from.cell);
    if (far < least) [best, least] = [slot, far];
  }
  if (best < 0) return '';
  const thing = state.things.get(things[best]) as GameStateThing;
  const s = ecoVariant_of(eco, best);
  const act = gameNatureActs_of(thing);
  const group = lifeOpinion_group(from);
  const pack = eco.packs.of[best];
  return `animal ${thing.id}: ${act < 0 ? 'minds someone' : ecoDeed_ACTS[act]} · wellbeing ${ecoEase_of(eco, eco.node[best], s)} · food ${100 - thing.hunger} % · ${pack < 0 ? 'alone' : `pack of ${eco.packs.count[pack]}`} · bears ${s.warm[0]}…${s.warm[1]}°${eco.gene[best] ? ' (not as its kind)' : ''} · level ${s.level}${group < 0 ? '' : ` · thinks ${lifeOpinion_get(state, thing, group)} of you`}`;
}
