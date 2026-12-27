// @file Where a complex biota species may live: one or two ambients of its celestial body and a temperature range for each, drawn from the places that body really has (LIFE.md §18). Independent of how it moves.
//
// Species are made after their body, so a habitat is never wished for: the body's places (open ground, sea, each cave)
// are listed first, and the species takes one or two different ambients among them with a window of `habitat.spread`
// degrees inside what is found there.
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { LifeBiotaConfig, LifeBiotaRange } from './lifeBiota';
import { lifeBiota_CONFIG } from './lifeBiota';
import type { WorldBodyGame, WorldBodyGameAmbient } from './worldBodyGame';
import { worldBodyGame_liquidAmbient } from './worldBodyGame';
import { worldBodyMap_SURFACE } from './worldBodyMap';

export interface LifeBiotaHabitat {
  ambient: WorldBodyGameAmbient;
  /** °C, least and most. */
  min: number;
  max: number;
}

/** Every ambient of a body, with the coldest and hottest it gets there. Lava is no place to live. */
export function lifeBiotaHabitat_places(body: WorldBodyGame): LifeBiotaHabitat[] {
  const places = new Map<WorldBodyGameAmbient, LifeBiotaHabitat>();
  const lifeBiotaHabitat_add = (ambient: WorldBodyGameAmbient, min: number, max: number): void => {
    const known = places.get(ambient);
    places.set(ambient, known ? { ambient, min: Math.min(known.min, min), max: Math.max(known.max, max) } : { ambient, min, max });
  };
  const { map, values } = body;
  for (let cell = 0; cell < map.grid.cellCount; cell++) {
    const kind = map.surface[cell];
    if (kind === worldBodyMap_SURFACE.lava) continue;
    const wet = kind === worldBodyMap_SURFACE.sea && values.ocean;
    lifeBiotaHabitat_add(wet ? worldBodyGame_liquidAmbient(values.ocean!) : body.air, map.temperature[cell] - map.swing[cell], map.temperature[cell] + map.swing[cell]);
  }
  body.caves.forEach((cave, i) => {
    const pocket = map.pockets[i];
    if (!pocket.hot && cave.ambient !== 'lava') lifeBiotaHabitat_add(cave.ambient, pocket.temperature - pocket.swing, pocket.temperature + pocket.swing);
  });
  return [...places.values()];
}

/** A species' habitat on a body: always at least one place, unless the body is all lava. */
export function lifeBiotaHabitat_roll(body: WorldBodyGame, seed: number, config: LifeBiotaConfig = lifeBiota_CONFIG): LifeBiotaHabitat[] {
  const pool = lifeBiotaHabitat_places(body);
  const ambients = config.habitat.ambients as LifeBiotaRange;
  const spread = config.habitat.spread as LifeBiotaRange;
  let counter = 0;
  const lifeBiotaHabitat_dice = (min: number, max: number): number => gameRandom_range(min, max, seed, body.values.index, 5000 + ++counter, gameRandom_PURPOSE.biota);
  const count = Math.min(pool.length, lifeBiotaHabitat_dice(ambients[0], ambients[1]));
  const out: LifeBiotaHabitat[] = [];
  for (let i = 0; i < count; i++) {
    const place = pool.splice(lifeBiotaHabitat_dice(0, pool.length - 1), 1)[0];
    const middle = lifeBiotaHabitat_dice(place.min, place.max);
    const half = lifeBiotaHabitat_dice(spread[0], spread[1]) >> 1;
    out.push({ ambient: place.ambient, min: Math.max(place.min, middle - half), max: Math.min(place.max, middle + half) });
  }
  return out;
}
