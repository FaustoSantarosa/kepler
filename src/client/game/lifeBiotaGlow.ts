// @file Bioluminescence: whether a species glows, by which of the materials it is made of, and what of it (LIFE.md §19). Looks only.
//
// Its color is always that of a material in its body, so a color says something true about it. Numbers by material:
// gameMaterials.config.json `biotaGlow`. The dice are its own: no body changes shape because it glows or not.
import { gameMaterials_CONFIG, gameMaterials_LIST } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { LifeBiotaValues } from './lifeBiota';
import { lifeBiota_GLOWS } from './lifeBiota';
import type { LifeBiotaPlan } from './lifeBiotaPlan';

export const lifeBiotaGlow_PARTS = ['tips', 'feelers', 'eyes', 'nose', 'tail', 'limbs', 'body'] as const;
export type LifeBiotaGlowPart = (typeof lifeBiotaGlow_PARTS)[number];
type Small = 'tips' | 'feelers' | 'eyes' | 'nose';

export interface LifeBiotaGlowLook {
  material: string;
  hue: number;
  sat: number;
  light: number;
  strength: number;
  parts: LifeBiotaGlowPart[];
}

/** What a full genome's glow looks like. */
export function lifeBiotaGlow_of(v: LifeBiotaValues): LifeBiotaGlowLook | null {
  const material = lifeBiota_GLOWS[v['glow.material']] ?? 'nothing';
  const parts = lifeBiotaGlow_PARTS.filter((part) => v[`glow.${part}`] === 1);
  if (material === 'nothing' || !parts.length) return null;
  const { hue, sat, light, strength } = gameMaterials_CONFIG.biotaGlow.materials[material];
  return { material, hue, sat, light, strength, parts };
}

/** Rolls a species' glow into its genome. `units`: its body's composition, the nine materials first (ecoMatter). */
export function lifeBiotaGlow_give(genome: LifeBiotaValues, plan: LifeBiotaPlan, units: readonly number[], cave: boolean, seed: number): void {
  const { cave: more, extent, parts, materials } = gameMaterials_CONFIG.biotaGlow;
  let counter = 0;
  const lifeBiotaGlow_roll = (min: number, max: number): number => gameRandom_range(min, max, seed, 0, ++counter, gameRandom_PURPOSE.biotaGlow);
  const lifeBiotaGlow_pick = <K extends string>(weights: Record<K, number>, among: readonly K[]): K => {
    let left = lifeBiotaGlow_roll(1, Math.max(1, among.reduce((sum, key) => sum + weights[key], 0)));
    return among.find((key) => (left -= weights[key]) <= 0) ?? among[0];
  };
  genome['glow.material'] = 0;
  for (const part of lifeBiotaGlow_PARTS) genome[`glow.${part}`] = 0;
  // Of several materials the likeliest to glow does.
  const [best] = gameMaterials_LIST.filter((_, i) => units[i] > 0).sort((a, b) => materials[b].chance - materials[a].chance);
  if (!best || lifeBiotaGlow_roll(1, 1000) > (cave ? Math.trunc((materials[best].chance * more) / 100) : materials[best].chance)) return;
  genome['glow.material'] = lifeBiota_GLOWS.indexOf(best);

  const v = plan.values;
  const has: Record<Small, boolean> = { tips: plan.limbs > 0, feelers: v['feelers.count'] > 0, eyes: v['eyes.count'] > 0, nose: v['nose.size'] > 0 && v['sense.at'] < 50 };
  const small = (Object.keys(has) as Small[]).filter((part) => has[part]);
  const much = lifeBiotaGlow_pick(extent, ['one', 'some', 'limbs', 'body']);
  if (much === 'body' || (much === 'limbs' && plan.limbs > 0)) {
    genome[`glow.${much}`] = 1;
    return;
  }
  if (!small.length) genome['glow.tail'] = 1;
  for (let left = much === 'some' ? lifeBiotaGlow_roll(2, 3) : 1; left > 0 && small.length; left--) {
    const part = lifeBiotaGlow_pick(parts, small);
    genome[`glow.${part}`] = 1;
    small.splice(small.indexOf(part), 1);
  }
}
