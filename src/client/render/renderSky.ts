// @file Turns the sky (sun direction, bodies, in the planet's frame) and a planet's hue into drawable sizes and colors.
import type { RenderWorldSky } from './renderWorld';

/** The sky: positions in the planet's frame (world units), from renderOrbits. */
export interface RenderSkyInput {
  sun: [number, number, number];
  bodies: { position: [number, number, number]; size: number; color: number; isStar: boolean; label?: string; index?: number }[];
}

/** Bodies are brought closer and drawn larger than life so they read in the sky. */
export function renderSky_surface(sky: RenderSkyInput): RenderWorldSky {
  const len = Math.hypot(...sky.sun) || 1;
  return {
    sunDirection: [sky.sun[0] / len, sky.sun[1] / len, sky.sun[2] / len],
    bodies: sky.bodies.map((b) => {
      const d = Math.hypot(...b.position) || 1;
      const shown = Math.min(1500, 300 + d * 0.6);
      const scale = shown / d;
      // Apparent size kept, exaggerated 3x so planets read as discs; never more than a quarter of their distance.
      const radius = Math.min(shown * 0.25, b.isStar ? b.size * scale * 2 : Math.max(4, ((b.size / 2) * 3 * shown) / d));
      return { position: [b.position[0] * scale, b.position[1] * scale, b.position[2] * scale], radius, color: b.color, isStar: b.isStar };
    }),
  };
}

/**
 * Space view: every body where it really is and as big as it really is (the ship lands on these spheres), labelled.
 * Radius matches the game's touch-down sphere (gameShip_radius): star = size, planet or moon = size / 2 + 0.5.
 */
export function renderSky_trueScale(sky: RenderSkyInput): RenderWorldSky {
  const len = Math.hypot(...sky.sun) || 1;
  return {
    sunDirection: [sky.sun[0] / len, sky.sun[1] / len, sky.sun[2] / len],
    bodies: sky.bodies.map((b) => ({
      position: [b.position[0], b.position[1], b.position[2]],
      radius: b.isStar ? b.size : b.size / 2 + 0.5,
      color: b.color,
      isStar: b.isStar,
      label: b.label,
      index: b.index,
    })),
  };
}

/** Ground colors per material (worldPlanet_MATERIAL: soil, sand, rock, snow, seabed, ash, iceWater, iceMethane, iceAmmonia),
 * tinted by the planet's hue; each ice keeps its own color (pale blue, pale amber, pale teal). */
export function renderSky_palette(hue: number, air: string): number[] {
  const renderSky_tint = (h: number, s: number, l: number) => renderSky_hsl((h + 360) % 360, s, l);
  const soil = air === 'none' ? renderSky_tint(hue, 0.15, 0.55) : renderSky_tint(hue, 0.45, 0.52);
  return [soil, renderSky_tint(45, 0.5, 0.7), renderSky_tint(hue + 20, 0.1, 0.58), renderSky_tint(210, 0.15, 0.94), renderSky_tint(hue + 180, 0.3, 0.42), renderSky_tint(hue, 0.12, 0.42), renderSky_tint(195, 0.35, 0.86), renderSky_tint(35, 0.6, 0.82), renderSky_tint(168, 0.45, 0.85)];
}

/** Sky color at full day for an atmosphere. */
export function renderSky_color(air: string): number {
  const byAir: Record<string, number> = { oxygen: 0x6fa8dc, nitrogen: 0x8ab4d8, methane: 0xc0a060, co2: 0xd09070, helium: 0x9fc4e8, none: 0x1a2040 };
  return byAir[air] ?? 0x6fa8dc;
}

/**
 * The sky's middle band by day (between the deep color overhead and the pale horizon), per atmosphere: for now a small
 * hue turn (degrees) and lightness step from the main sky color. Each air can be given its own later.
 */
const MIDDLE_SHIFT: Record<string, { hue: number; light: number }> = {
  oxygen: { hue: 10, light: 0.06 },
  nitrogen: { hue: -22, light: 0.05 },
  methane: { hue: 8, light: 0.05 },
  co2: { hue: -10, light: 0.05 },
  helium: { hue: -6, light: 0.08 },
  none: { hue: 0, light: 0.02 },
};

/** Sky color of the middle band at full day for an atmosphere. */
export function renderSky_middleColor(air: string): number {
  const shift = MIDDLE_SHIFT[air] ?? { hue: 8, light: 0.05 };
  const [h, s, l] = renderSky_toHsl(renderSky_color(air));
  return renderSky_hsl((h + shift.hue + 360) % 360, s, Math.min(1, Math.max(0, l + shift.light)));
}

/** 0xRRGGBB → [hue 0..360, saturation 0..1, lightness 0..1]. */
function renderSky_toHsl(color: number): [number, number, number] {
  const r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function renderSky_hsl(h: number, s: number, l: number): number {
  const a = s * Math.min(l, 1 - l);
  const renderSky_channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (renderSky_channel(0) << 16) | (renderSky_channel(8) << 8) | renderSky_channel(4);
}
