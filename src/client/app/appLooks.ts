// @file How generated species look, for the renderer: type key -> look numbers (shape, hue, size, solids, how it moves), from the run's species.
import type { GameState } from '../game/gameState';
import { lifeSpecies_moves } from '../game/lifeSpecies';
import type { RenderShapesLook } from '../render/renderShapes';

let cachedFor: unknown = null;
let cached = new Map<string, RenderShapesLook>();

/** Same species list → same map (built once per flight). */
export function appLooks_forState(state: GameState): Map<string, RenderShapesLook> {
  if (cachedFor === state.species) return cached;
  cachedFor = state.species;
  cached = new Map(state.species.map((s) => [s.typeKey, {
    ...s.look, size: s.look.size / 100, kind: lifeSpecies_moves(s),
  }]));
  return cached;
}
