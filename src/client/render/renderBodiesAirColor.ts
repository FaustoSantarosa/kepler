// @file The colors of a body's air: each layer's drawn per body from its kind's range (`colors` in renderBodiesAir.config.json:
// two colors, the body's lies anywhere between them), by the body's seed: the same on every crew member's screen, and the
// same for its sphere seen from space (renderBodiesAir) and its sky seen from the ground (renderSky).
import config from './renderBodiesAir.config.json';

export type RenderBodiesAirColorLayer = 'outer' | 'inner';

/** Each layer's own random draw. */
const SALT: Record<RenderBodiesAirColorLayer, number> = { outer: 11, inner: 23 };

/** The seed of a body's air (colors, swirls, how its inner layer varies). */
export function renderBodiesAirColor_seed(runSeed: number, bodyIndex: number): number {
  return runSeed + bodyIndex * 37;
}

/** A layer's color (0xRRGGBB) for an air (unknown: oxygen's); without a body's seed, the middle of its range. */
export function renderBodiesAirColor_of(air: string, layer: RenderBodiesAirColorLayer, seed?: number): number {
  const colors = config.colors as Record<string, Record<RenderBodiesAirColorLayer, string[]>>;
  const [from, to] = (colors[air] ?? colors.oxygen)[layer].map((hex) => parseInt(hex.slice(1), 16) || 0);
  const wave = seed === undefined ? 0.5 : Math.sin((seed % 10007) * 12.9898 + SALT[layer] * 78.233) * 43758.5453;
  const share = wave - Math.floor(wave);
  const renderBodiesAirColor_mix = (shift: number) => Math.round(((from >> shift) & 255) * (1 - share) + ((to >> shift) & 255) * share) << shift;
  return renderBodiesAirColor_mix(16) | renderBodiesAirColor_mix(8) | renderBodiesAirColor_mix(0);
}
