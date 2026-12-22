// @file The material group limit every generated (parametric) model keeps to, and the seeded pick of a group.
//
// Each group is one more draw call per model, so all generated models share one low limit. The parametric lab counts
// the groups of what it shows against it.

/** Most material groups one generated model may use. */
export const renderMaterialGroups_MAX = 4;

/** A group (0 … MAX - 1) for one face of one part: the same seed always paints the same model. */
export function renderMaterialGroups_pick(seed: number, part: number, face = 0): number {
  let h = Math.imul(seed ^ Math.imul(part + 1, 0x9e3779b1) ^ Math.imul(face + 1, 0x85ebca6b), 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
  h ^= h >>> 13;
  return (h >>> 0) % renderMaterialGroups_MAX;
}
