// @file How well a species is at a place right now: the surface temperature against the ones it bears, and the air (or liquid) against the ones it bears. Growth, breeding and hatching all follow it, so a yearly cycle is the temperature's and nothing else's (ECOLOGY.md §10).
import { ecoPlace_ambient, ecoPlace_degrees } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';

/** What an ambient is to a species (EcoSpecies.airs). */
export const ecoEase_AIR = { harms: 0, borne: 1, good: 2 } as const;

/** Degrees out of what a species bears at a node (0 = it bears it). */
export function ecoEase_strain(state: EcoState, node: number, s: EcoSpecies): number {
  const t = ecoPlace_degrees(state.place, node, s.wet);
  return t < s.warm[0] ? s.warm[0] - t : t > s.warm[1] ? t - s.warm[1] : 0;
}

/** How much it likes a temperature: 100 in the inner half of what it bears, down to 0 at the edges and beyond. */
export function ecoEase_warmth(t: number, warm: readonly [number, number]): number {
  const inside = Math.min(t - warm[0], warm[1] - t);
  return inside <= 0 ? 0 : Math.min(100, Math.trunc((inside * 400) / Math.max(1, warm[1] - warm[0])));
}

/** What the air or liquid at a node is to it now. */
export function ecoEase_air(state: EcoState, node: number, s: EcoSpecies): number {
  return s.airs[ecoPlace_ambient(state.place, node, s.wet)];
}

/** Temperature and air together, 0 … 100. */
export function ecoEase_of(state: EcoState, node: number, s: EcoSpecies): number {
  const air = ecoEase_air(state, node, s);
  if (air === ecoEase_AIR.harms) return 0;
  const warmth = ecoEase_warmth(ecoPlace_degrees(state.place, node, s.wet), s.warm);
  return air === ecoEase_AIR.good ? warmth : Math.trunc((warmth * ecoRules_CONFIG.airs.borne) / 100);
}
