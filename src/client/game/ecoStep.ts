// @file One step of an ecosystem (a couple of seconds of the game): the temperature, every individual in slot order (eggs: ecoBreed, rooted life, animals: ecoMind), then who leads in each air and sea.
import { ecoBreed_egg, ecoBreed_sprout } from './ecoBreed';
import { ecoDeed_DONE, ecoDeed_act, ecoDeed_clear, ecoDeed_done } from './ecoDeed';
import { ecoEase_AIR, ecoEase_air, ecoEase_of, ecoEase_strain } from './ecoEase';
import { ecoMatter_COUNT, ecoMatter_SOLIDS, ecoMatter_points, ecoMatter_settle, ecoMatter_state, ecoMatter_take } from './ecoMatter';
import { ecoMind_act } from './ecoMind';
import { ecoPlace_NEAR, ecoPlace_ring, ecoPlace_warm } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_dice, ecoState_die } from './ecoState';
import { ecoVariant_of } from './ecoVariant';

export function ecoStep_run(state: EcoState): void {
  const { place } = state;
  const { time, scores } = ecoRules_CONFIG;
  state.step++;
  ecoDeed_clear(state);
  if (state.step % time.temperatureEvery === 0) ecoPlace_warm(place, state.step * time.stepTicks + state.sky);
  const top = state.top;
  for (let slot = 0; slot < top; slot++) {
    if (state.kind[slot] < 0 || state.born[slot] === state.step) continue;
    const s = ecoVariant_of(state, slot);
    if (state.egg[slot]) ecoBreed_egg(state, slot, s);
    // Everyone has its own length of life, ± a quarter.
    else if (state.step - state.born[slot] > s.life - (s.life >> 2) + ((slot * 7919 + state.born[slot] * 31) & 0x7fffffff) % (s.life >> 1)) ecoState_die(state, slot, 3);
    else if (s.rooted) ecoStep_rooted(state, slot, s);
    else ecoMind_act(state, slot, s);
  }
  place.zones.forEach((zone, who) => {
    if (ecoMatter_settle(zone.air, scores.margin)) state.events.push({ step: state.step, kind: 'air', who, now: zone.air.lead });
    if (ecoMatter_settle(zone.sea, scores.margin)) state.events.push({ step: state.step, kind: 'sea', who, now: zone.sea.lead });
  });
}

/** Rooted life: takes in a unit now and then, the better it is there the more often; a full belly makes a child. Out of what it bears it withers. */
function ecoStep_rooted(state: EcoState, slot: number, s: EcoSpecies): void {
  const { rooted } = ecoRules_CONFIG;
  ecoDeed_act(state, slot, 'grow');
  const node = state.node[slot];
  const strain = ecoEase_strain(state, node, s);
  const harmed = ecoEase_air(state, node, s) === ecoEase_AIR.harms;
  if (strain > 0 || harmed) {
    state.energy[slot] -= (strain > 0 ? 1 + (strain >> 2) : 0) + (harmed ? rooted.choke : 0);
    if (state.energy[slot] <= 0) ecoState_die(state, slot, harmed ? 2 : 1);
    return;
  }
  const ease = ecoEase_of(state, node, s);
  state.energy[slot] = Math.min(s.stomach, state.energy[slot] + 2);
  const every = Math.max(1, Math.trunc((rooted.every * 10000) / (Math.max(5, ease) * s.pace)));
  if ((state.step + slot) % every !== 0) return;
  if (state.fed[slot] < s.units && ecoStep_absorb(state, slot, node, s)) {
    state.fed[slot]++;
    ecoDeed_done(state, slot, ecoDeed_DONE.ate);
  }
  if (state.fed[slot] >= s.units) ecoBreed_sprout(state, slot, s);
}

/** One unit of its diet from the ground within its roots' reach, else from the air or the sea. */
function ecoStep_absorb(state: EcoState, slot: number, node: number, s: EcoSpecies): boolean {
  const { place, ground } = state;
  const layer = node >= place.cells ? place.cells : 0;
  const from = (node - layer) * ecoPlace_NEAR;
  const reach = ecoPlace_ring(ecoRules_CONFIG.rooted.reach + 1);
  for (let k = 0; k < reach; k++) {
    const cell = place.near[from + k];
    if (cell < 0 || place.part[cell + layer] !== s.part) continue;
    for (const i of s.solids) {
      if (ground[(cell + layer) * ecoMatter_SOLIDS + i] === 0) continue;
      ground[(cell + layer) * ecoMatter_SOLIDS + i]--;
      return true;
    }
  }
  const zone = place.zones[s.zone];
  for (let i = ecoMatter_SOLIDS; i < ecoMatter_COUNT; i++) {
    if (!s.diet[i]) continue;
    // The thinner a gas or a liquid, the less often roots and leaves catch some: so it builds up while much is given off.
    const score = ecoMatter_state(i) === 'gas' ? zone.air : zone.sea;
    if (ecoState_dice(state, slot, 11, score.start * 100) < ecoMatter_points(score, i) * ecoRules_CONFIG.rooted.pull && ecoMatter_take(score, i)) return true;
  }
  return false;
}
