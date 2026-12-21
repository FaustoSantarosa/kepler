// @file A body's surface temperature at a point (notes WORLD.md §7.8): distance (in the base), spin latitude, the hot
// and cold faces of a locked body, all damped by pressure; and the habitable shadow of a moon held toward the sun.
// Integers only; directions in permille of a unit vector, in the body's own frame (+Y spin axis, +X sagittal).
import type { WorldBodyConfig, WorldBodyLiquid, WorldBodyValues } from './worldBody';
import { worldBody_CONFIG } from './worldBody';

/** Share of the sphere's area on each locked face (2/5 hot, 2/5 cold): a cap of area f starts at x = 1 − 2f. */
const FACE_PM = 200;

/** Temperature at the direction (x, y, z in permille). */
export function worldBodyHeat_at(values: WorldBodyValues, x: number, y: number, settings: WorldBodyConfig = worldBody_CONFIG): number {
  const T = settings.temperature;
  const damp = values.dampPercent;
  let t = values.baseTemperature - Math.trunc((T.pole * Math.abs(y) * damp) / 100000);
  if (values.hotSide !== 0) {
    const toward = x * values.hotSide;
    if (toward > FACE_PM) t += Math.trunc((T.lockHot * damp) / 100);
    else if (toward < -FACE_PM) t -= Math.trunc((T.lockCold * damp) / 100);
  }
  if (values.shadowMoon >= 0) {
    // The moon hangs over the sub-solar point (+X): its shadow is a disc about its own size, cut by a narrow ring.
    const edge = worldBodyHeat_shadowEdge(values);
    if (x >= edge) t = T.habitable;
    else if (x >= edge - T.shadowRing) t = T.habitable + Math.trunc(((t - T.habitable) * (edge - x)) / Math.max(1, T.shadowRing));
  }
  return t;
}

/** The shadow's edge as x in permille: cos of the angle the moon's radius spans seen from the planet's center. */
export function worldBodyHeat_shadowEdge(values: WorldBodyValues): number {
  const s = Math.floor((values.shadowRadius * 1000) / Math.max(1, values.surfaceRadius));
  return Math.floor(Math.sqrt(Math.max(0, 1000000 - s * s)));
}

/** Whether a sea of this liquid at this temperature has frozen (once, at generation; seas never thaw or freeze later). */
export function worldBodyHeat_frozen(liquid: WorldBodyLiquid, temperature: number, settings: WorldBodyConfig = worldBody_CONFIG): boolean {
  return temperature < settings.freezing[liquid];
}

/** Inside a locked body's sun-facing 2/5 (no depressions there). */
export function worldBodyHeat_onHotFace(values: WorldBodyValues, x: number): boolean {
  return values.hotSide !== 0 && x * values.hotSide > FACE_PM;
}
