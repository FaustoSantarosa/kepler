// @file The ice of a sea (decision 0088): which of its cells never freeze, freeze and melt with the seasons, or never melt, and which are frozen at a moment. Worked out from the mean temperature and the season alone (day and night would only make it flicker), never stored: same seed and moment, same ice.
import { ecoRules_CONFIG } from './ecoRules';
import { gameTrig_ONE } from './gameTrig';
import type { WorldBodyConfig, WorldBodyValues } from './worldBody';
import { worldBody_CONFIG } from './worldBody';

/** What a cell's sea does over the year (land and lava: never). */
export const worldIce_KIND = { never: 0, sometimes: 1, always: 2 } as const;

/** A body's values with the seasons as strong as the ice and the ecology need them: `yearly` % of the generator's, `most` degrees at most (ecoRules climate). */
export function worldIce_climate(values: WorldBodyValues): WorldBodyValues {
  const { yearly, most } = ecoRules_CONFIG.climate;
  return { ...values, swingSeason: Math.min(most, Math.trunc((values.swingSeason * yearly) / 100)) };
}

/** How far the season (−ONE … ONE) moves the temperature at latitude y (permille), for a body's `swingSeason`. */
export function worldIce_season(swingSeason: number, y: number, season: number): number {
  return Math.trunc((swingSeason * season * y) / (1000 * gameTrig_ONE));
}

/** What a sea cell does: `mean` its middle temperature, y its latitude (permille); `climate` from worldIce_climate. */
export function worldIce_kind(climate: WorldBodyValues, mean: number, y: number, settings: WorldBodyConfig = worldBody_CONFIG): number {
  if (!climate.ocean) return worldIce_KIND.never;
  const freezing = settings.freezing[climate.ocean];
  const swing = Math.abs(worldIce_season(climate.swingSeason, y, gameTrig_ONE));
  if (mean + swing < freezing) return worldIce_KIND.always;
  return mean - swing < freezing ? worldIce_KIND.sometimes : worldIce_KIND.never;
}

/** Whether a sea cell is frozen in a season. */
export function worldIce_frozen(climate: WorldBodyValues, mean: number, y: number, season: number): boolean {
  return !!climate.ocean && mean + worldIce_season(climate.swingSeason, y, season) < worldBody_CONFIG.freezing[climate.ocean];
}
