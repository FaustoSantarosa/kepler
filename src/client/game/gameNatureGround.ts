// @file What lies on the ground of the CB being looked at, from its ecosystem: the matter of the dead and of what everyone leaves, seeds and spores. Only to be drawn: nothing of it is a thing.
//
// The host reads it from the ecosystem at work; everyone else from the last one that came with a keyframe.
import { ecoDigest_read } from './ecoDigest';
import { ecoMatter_LIST, ecoMatter_SOLIDS } from './ecoMatter';
import type { EcoPlace } from './ecoPlace';
import { ecoPlace_make } from './ecoPlace';
import type { EcoState } from './ecoState';
import { gameCave_LAYER, gameCave_terrainAt } from './gameCave';
import { gameNatureThings_species } from './gameNatureThings';
import type { GameState } from './gameState';
import { lifeNature_of } from './lifeNature';
import type { WorldSystem } from './worldSystem';
import { worldBodyMap_SURFACE } from './worldBodyMap';

export interface GameNatureGroundPile {
  what: 'matter' | 'seed' | 'spore';
  cell: number;
  layer: number;
  /** Height of the ground there (z units). */
  z: number;
  /** Matter: units there, and of what (gameMaterials_LIST). */
  count: number;
  material: string;
  /** Seeds and spores: their species' color (0 … 359) and size (as LifeSpeciesDef's). */
  hue: number;
  size: number;
}

/** The last list, and what it was made from: the ecosystem and its step, or the bytes. */
let last: { from: unknown; step: number; here: number; list: GameNatureGroundPile[] } = { from: null, step: -1, here: 0, list: [] };
/** Who has no ecosystem at work: the place its bytes are read into. */
let place: { system: WorldSystem; body: number; place: EcoPlace | null } | null = null;

/** The same list until something may have changed. */
export function gameNatureGround_list(state: GameState): readonly GameNatureGroundPile[] {
  const body = state.planet.bodyIndex;
  const eco = state.nature?.live.get(body)?.eco;
  const digest = eco ? undefined : state.nature?.digests.get(body);
  const [from, step] = [eco ?? digest ?? null, eco?.step ?? 0];
  if (last.from === from && last.step === step && last.here === state.here) return last.list;
  const now = eco ?? (digest?.length ? gameNatureGround_read(state, body, digest) : null);
  last = { from, step, here: state.here, list: now ? gameNatureGround_piles(state, now) : [] };
  return last.list;
}

function gameNatureGround_read(state: GameState, body: number, digest: Uint8Array): EcoState | null {
  if (place?.system !== state.system || place.body !== body) place = { system: state.system, body, place: ecoPlace_make(state.system, body) };
  return place.place && ecoDigest_read(place.place, lifeNature_of(state.system, body), digest).state;
}

function gameNatureGround_piles(state: GameState, eco: EcoState): GameNatureGroundPile[] {
  const { cells, body } = eco.place;
  const list: GameNatureGroundPile[] = [];
  const gameNatureGround_at = (node: number): Pick<GameNatureGroundPile, 'cell' | 'layer' | 'z'> | null => {
    const layer = node >= cells ? gameCave_LAYER : 1;
    const cell = layer === 1 ? node : node - cells;
    // Under ice that never melts nothing is seen (it is ground).
    if (eco.place.wet[node] && layer === 1 && body.map.surface[cell] === worldBodyMap_SURFACE.ice) return null;
    return { cell, layer, z: gameCave_terrainAt(state, layer, cell) };
  };
  eco.ground.forEach((count, i) => {
    if (!count) return;
    const at = gameNatureGround_at(Math.trunc(i / ecoMatter_SOLIDS));
    if (at) list.push({ what: 'matter', ...at, count, material: ecoMatter_LIST[i % ecoMatter_SOLIDS], hue: 0, size: 0 });
  });
  const species = gameNatureThings_species(state, eco);
  for (let slot = 0; slot < eco.top; slot++) {
    if (eco.kind[slot] < 0 || !eco.egg[slot]) continue;
    const s = eco.species[eco.kind[slot]];
    const look = species.get(s.id)?.look;
    const at = s.rooted && s.means !== 'fruit' && look ? gameNatureGround_at(eco.node[slot]) : null;
    if (at && look) list.push({ what: s.means === 'spores' ? 'spore' : 'seed', ...at, count: 1, material: '', hue: look.hue, size: look.size });
  }
  return list;
}
