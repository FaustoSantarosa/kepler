// @file Turns the game's integer sky (sun direction, bodies on rails) and a planet's hue into drawable floats and colors.
import type { RenderWorldSky } from './renderWorld';

/** The game's sky: integer positions in the planet's frame (world units). */
export interface RenderSkyInput {
  sun: [number, number, number];
  bodies: { position: [number, number, number]; size: number; color: number; isStar: boolean; name?: string }[];
}

/** Bodies are brought closer and drawn larger than life so they read in the sky. */
export function renderSky_fromIntegers(sky: RenderSkyInput): RenderWorldSky {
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
      label: b.name,
    })),
  };
}

/** Ground colors per material (soil, sand, rock, snow, seabed, ash), tinted by the planet's hue. */
export function renderSky_palette(hue: number, air: string): number[] {
  const renderSky_tint = (h: number, s: number, l: number) => renderSky_hsl((h + 360) % 360, s, l);
  const soil = air === 'none' ? renderSky_tint(hue, 0.15, 0.55) : renderSky_tint(hue, 0.45, 0.52);
  return [soil, renderSky_tint(45, 0.5, 0.7), renderSky_tint(hue + 20, 0.1, 0.58), renderSky_tint(210, 0.15, 0.94), renderSky_tint(hue + 180, 0.3, 0.42), renderSky_tint(hue, 0.12, 0.42)];
}

/** How many clouds an atmosphere has (none without air). */
export function renderSky_cloudCount(air: string): number {
  const byAir: Record<string, number> = { oxygen: 28, nitrogen: 22, methane: 34, co2: 40, none: 0 };
  return byAir[air] ?? 20;
}

/** Sky color at full day for an atmosphere. */
export function renderSky_color(air: string): number {
  const byAir: Record<string, number> = { oxygen: 0x6fa8dc, nitrogen: 0x8ab4d8, methane: 0xc0a060, co2: 0xd09070, none: 0x1a2040 };
  return byAir[air] ?? 0x6fa8dc;
}

function renderSky_hsl(h: number, s: number, l: number): number {
  const a = s * Math.min(l, 1 - l);
  const renderSky_channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (renderSky_channel(0) << 16) | (renderSky_channel(8) << 8) | renderSky_channel(4);
}
