// @file How generated species look, for the renderer: type key -> look numbers (shape, hue, size), from the run's species.
import type { GameState } from '../game/gameState';
import type { RenderShapesLook } from '../render/renderShapes';

let cachedFor: unknown = null;
let cached = new Map<string, RenderShapesLook>();

/** Same species list → same map (built once per flight). */
export function appLooks_forState(state: GameState): Map<string, RenderShapesLook> {
  if (cachedFor === state.species) return cached;
  cachedFor = state.species;
  cached = new Map(state.species.map((s) => [s.typeKey, { shape: s.look.shape, hue: s.look.hue, size: s.look.size / 100 }]));
  return cached;
}
