// @file How generated species look, for the renderer: type key -> look numbers (shape, hue, size, solids, how it moves), from the run's species.
import { gameBoss_TUNING, gameBoss_facts } from '../game/gameBoss';
import type { GameState } from '../game/gameState';
import { lifeBody_plan } from '../game/lifeBody';
import { lifeSpecies_moves } from '../game/lifeSpecies';
import type { RenderShapesLook } from '../render/renderShapes';

let cachedFor: unknown = null;
let cachedText = '';
let cached = new Map<string, RenderShapesLook>();

/** Same species → same map (built once per flight; a guest gets the list anew with every keyframe). */
export function appLooks_forState(state: GameState): Map<string, RenderShapesLook> {
  if (cachedFor === state.species) return cached;
  cachedFor = state.species;
  const text = JSON.stringify(state.species);
  if (text === cachedText) return cached;
  cachedText = text;
  cached = new Map(state.species.map((s) => [s.typeKey, {
    ...s.look, size: s.look.size / 100, kind: lifeSpecies_moves(s), plan: lifeBody_plan(state.system, s),
  }]));
  for (const s of state.species) {
    const look = gameBoss_facts(state, s) && cached.get(s.typeKey); // the run's one boss: gameBoss_key
    if (look) cached.set(`${s.typeKey}!`, { ...look, hue: (look.hue + gameBoss_TUNING.hue) % 360, size: look.size * gameBoss_TUNING.size });
  }
  return cached;
}
