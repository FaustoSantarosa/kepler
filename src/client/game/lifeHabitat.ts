// @file Where a species can live all year, day and night: the temperatures it stands, against each cell's (LIFE.md §14).
//
// Humans: 0–40 °C (worldBody.config.json `habitable`). A species from a mild home stands the same; any other stands
// its home's mean temperature ± HOME_SPREAD. Dwellings are built only on such ground.
import type { GameState } from './gameState';
import type { LifeSpeciesDef } from './lifeSpecies';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyGame_of } from './worldBodyGame';

/** ± °C around its home's mean a species from a harsh home stands. */
const HOME_SPREAD = 30;

/** The temperatures (°C, least and most) a species stands. */
export function lifeHabitat_range(state: GameState, species: LifeSpeciesDef): [number, number] {
  const [low, high] = worldBody_CONFIG.habitable.temperature;
  const mean = worldBodyGame_of(state.system, species.home)?.temperature ?? low;
  return mean >= low && mean <= high ? [low, high] : [mean - HOME_SPREAD, mean + HOME_SPREAD];
}

/** Whether a cell of the entered planet stays within a range all year, day and night. */
export function lifeHabitat_allYear(state: GameState, range: readonly [number, number], cell: number): boolean {
  const map = worldBodyGame_of(state.system, state.planet.bodyIndex)?.map;
  return !!map && map.temperature[cell] - map.swing[cell] >= range[0] && map.temperature[cell] + map.swing[cell] <= range[1];
}
