// @file A ring's colors: a line of color points from its inner to its outer edge, turned round the center like an LP
// (one line for all of a body's crowns), cut into flat bands. Drawn by the body's seed, always off its first air's color.
import * as THREE from 'three';
import { renderBodiesAirColor_of } from './renderBodiesAirColor';
import config from './renderRing.config.json';

/**
 * `steps`: flat color bands from the inner to the outer edge, the same in every game (0 or 1 = a smooth gradient).
 * `points`: how many color points; `apart`: least distance between two (share of the whole width). `hue`: how far the
 * ring's hue is from its air's (degrees, either way); `vary…`: how far each point may be from the ring's own hue
 * (degrees), saturation and lightness (0..1). `seeThrough`: how many points' bands are see-through (never the first, the
 * last or two in a row) and how opaque those are. `light`: its own light, and how much more or less where it faces the
 * sun or away. `sunside`: the light left at its end away from the sun (`far`; 1 = no gradient), falling along the sun's
 * direction between the two `range` places (-1 the end away from the sun … 1 the end toward it) in so many flat `steps`
 * (0 or 1 = smooth); a ring facing the sun has none. `shadow`: the light left in its body's shadow, how soft that shadow's
 * edge is at the body, and how much softer one body radius behind it (shares of the body's radius).
 * `edgeOn`: see-through bands only, the more the flatter they are seen (`power`: how late it starts): how far they go
 * toward opaque, how much more light, and how much more with the sun behind them.
 */
export type RenderRingColorConfig = typeof config;
export const renderRingColor_CONFIG: RenderRingColorConfig = config;

export interface RenderRingColorPoint {
  /** 0 the ring's inner edge … 1 its outer edge. */
  at: number;
  color: THREE.Color;
  opacity: number;
}

/** Bands the shader has room for; a smooth gradient uses all of them. */
export const renderRingColor_MOST = 48;

function renderRingColor_random(seed: number): () => number {
  let k = 0;
  return () => {
    const wave = Math.sin((seed % 10007) * 12.9898 + (101 + k++) * 78.233) * 43758.5453;
    return wave - Math.floor(wave);
  };
}

/** A ring's color points, from the inside out. */
export function renderRingColor_points(air: string, seed: number): RenderRingColorPoint[] {
  const random = renderRingColor_random(seed);
  const renderRingColor_between = ([min, max]: number[]) => min + (max - min) * random();
  const renderRingColor_whole = ([min, max]: number[]) => Math.min(max, Math.floor(min + (max - min + 1) * random()));
  const renderRingColor_vary = (most: number) => (random() * 2 - 1) * most;
  const count = Math.max(2, renderRingColor_whole(config.points));
  const base = new THREE.Color(renderBodiesAirColor_of(air, 'outer', seed)).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const hue = base.h * 360 + renderRingColor_between(config.hue) * (random() < 0.5 ? -1 : 1);
  // First and last stand at the edges; the free width is shared out at random between the points.
  const free = Math.max(0, 1 - config.apart * (count - 1));
  const cuts = Array.from({ length: count - 2 }, random).sort((a, b) => a - b);
  const points = Array.from({ length: count }, (_, k): RenderRingColorPoint => {
    const at = k === 0 ? 0 : k === count - 1 ? 1 : cuts[k - 1] * free + (k * (1 - free)) / (count - 1);
    const h = (((hue + renderRingColor_vary(config.varyHue)) % 360) + 360) % 360;
    const s = THREE.MathUtils.clamp(base.s + renderRingColor_vary(config.varySaturation), 0, 1);
    const l = THREE.MathUtils.clamp(base.l + renderRingColor_vary(config.varyLight), 0.1, 0.9);
    return { at, color: new THREE.Color().setHSL(h / 360, s, l, THREE.SRGBColorSpace), opacity: 1 };
  });
  const open: number[] = Array.from({ length: Math.max(0, count - 2) }, (_, k) => k + 1);
  for (let left = Math.min(2, renderRingColor_whole(config.seeThrough.count)); left > 0 && open.length > 0; left--) {
    const chosen = open[Math.min(open.length - 1, Math.floor(random() * open.length))];
    points[chosen].opacity = renderRingColor_between(config.seeThrough.opacity);
    for (const near of [chosen - 1, chosen, chosen + 1]) if (open.includes(near)) open.splice(open.indexOf(near), 1);
  }
  return points;
}

/** The flat bands (r, g, b linear, opacity) of these points. A band is as see-through as the point it is nearest to. */
export function renderRingColor_bands(points: readonly RenderRingColorPoint[]): THREE.Vector4[] {
  const steps = config.steps < 2 ? renderRingColor_MOST : Math.min(renderRingColor_MOST, Math.round(config.steps));
  const mixed = new THREE.Color();
  return Array.from({ length: steps }, (_, k) => {
    const t = (k + 0.5) / steps;
    const next = Math.max(1, points.findIndex((p) => p.at >= t));
    const [a, b] = [points[next - 1], points[next]];
    const share = (t - a.at) / Math.max(1e-6, b.at - a.at);
    mixed.copy(a.color).lerp(b.color, share);
    return new THREE.Vector4(mixed.r, mixed.g, mixed.b, (share < 0.5 ? a : b).opacity);
  });
}
