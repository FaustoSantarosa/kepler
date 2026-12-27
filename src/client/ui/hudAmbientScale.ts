// @file The ambient sensor's temperature scale: where a temperature stands on its left arc, and the six colors of its gradient (hot, hot, mild, mild, cold, cold). The two mild ones span exactly the habitable temperatures.
import type { HudAmbientPlace } from './hudAmbient';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_mix } from './hudDraw';
import type { HudViewAmbient } from './hudView';

/** Most of the gradient's length each end keeps in its plain color. */
const PLAIN = 0.25;

export interface HudAmbientScale {
  /** Height of the current temperature. */
  y: number;
  /** The gradient's ends (its cuts). */
  top: number;
  bottom: number;
  habitable: boolean;
  /** Place (0 top … 1 bottom) and color. */
  stops: [number, string][];
  /** The color at the current temperature. */
  color: string;
}

export function hudAmbientScale_of(f: Pick<HudDrawFrame, 'night' | 'ink' | 'paper'>, ambient: HudViewAmbient, at: HudAmbientPlace): HudAmbientScale {
  const a = hudDraw_CONFIG.ambient;
  const colors = hudDraw_CONFIG.colors;
  const cut = (a.cutDegrees * Math.PI) / 180;
  const w = hudDraw_CONFIG.lines.main;
  const top = at.y - at.r * Math.cos(cut);
  const bottom = at.y + at.r * Math.cos(cut);
  const [low, high] = ambient.habitable;
  const half = (high - low) / 2;
  const whole = Math.max(1, half + a.temperatureOffset);
  // At the ends of the range the band's outer corner falls just on the gradient's end, so the miter is whole there too.
  const span = Math.asin(Math.max(0, Math.min(1, ((at.r + w / 2) * Math.cos(cut) - w / 2) / at.r)));
  const hudAmbientScale_y = (degrees: number): number => at.y - at.r * Math.sin(Math.max(-1, Math.min(1, (degrees - (low + high) / 2) / whole)) * span);
  const hudAmbientScale_place = (y: number): number => (y - top) / Math.max(1, bottom - top);

  const mild = f.night ? colors.ink : colors.mild; // the gradient's white is black at night
  const from = Math.max(0, Math.min(0.5, hudAmbientScale_place(hudAmbientScale_y(high))));
  const plain = Math.min(PLAIN, from);
  const stops: [number, string][] = [[0, colors.hot], [plain, colors.hot], [from, mild], [1 - from, mild], [1 - plain, colors.cold], [1, colors.cold]];
  const y = hudAmbientScale_y(ambient.temperature);
  const habitable = ambient.temperature >= low && ambient.temperature <= high;
  return { y, top, bottom, habitable, stops, color: habitable ? f.paper : hudAmbientScale_color(stops, hudAmbientScale_place(y)) };
}

function hudAmbientScale_color(stops: [number, string][], place: number): string {
  const next = stops.findIndex(([at]) => at >= place);
  if (next <= 0) return stops[next < 0 ? stops.length - 1 : 0][1];
  const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
  return hudDraw_mix(a, b, (place - from) / Math.max(1e-6, to - from));
}
