// @file The radiation arrow of the ambient sensor: the map's north arrow, as big against this circle as that one against the map, but inside out: its base under the circle's line, its tip toward the center. At the bottom without radiation; with any it goes round clockwise and shakes. Numbers: `radiation` in hudScreen.config.json, its shape `map`.
import { hudAlarm_drain } from './hudAlarm';
import type { HudAmbientPlace } from './hudAmbient';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_arrow } from './hudDraw';
import { hudMap_at } from './hudMap';

/** How far it has turned (0 down … 1 all the way), and when that was. */
let turned = 0;
let last = 0;

/** Where the arrow is now (canvas radians: down = π/2, clockwise grows). Call once a frame: it moves by itself. */
export function hudRadiation_angle(radiation: number, time: number): number {
  const r = hudDraw_CONFIG.radiation;
  const step = Math.max(0, Math.min(0.1, time - last)) / Math.max(0.01, r.turnSeconds);
  last = time;
  turned = radiation > 0 ? Math.min(1, turned + step) : Math.max(0, turned - step);
  const eased = turned * turned * (3 - 2 * turned);
  // Two uneven waves: it trembles, it does not swing.
  const beat = time * r.shakePerSecond * Math.PI * 2;
  const shake = radiation > 0 ? eased * r.shakeDegrees * (0.6 * Math.sin(beat) + 0.4 * Math.sin(beat * 1.73 + 1)) : 0;
  return Math.PI / 2 + ((r.turnDegrees * eased + shake) * Math.PI) / 180;
}

/** Its canvas: the sensor's circle. */
export function hudRadiation_box(at: HudAmbientPlace): { x: number; y: number; w: number; h: number } {
  const reach = at.r + hudDraw_CONFIG.lines.main;
  return { x: at.x - reach, y: at.y - reach, w: reach * 2, h: reach * 2 };
}

/** What its picture depends on: where it is, and its red flash. */
export function hudRadiation_key(angle: number, hurts: boolean, time: number): string {
  return `${angle.toFixed(4)}|${hurts && hudAlarm_drain(time)}`;
}

/** `hurts`: the radiation is costing health, it flashes red. `alone`: no sensor under it (no helmet), so its circle comes too. */
export function hudRadiation_draw(f: HudDrawFrame, at: HudAmbientPlace, angle: number, hurts: boolean, alone: boolean): void {
  const g = f.g;
  const { arrow, arrowRatio } = hudDraw_CONFIG.map;
  const line = hudDraw_CONFIG.lines.main;
  const base = (arrow * at.r) / hudMap_at(f.curves).r;
  // The base's corners on the middle of the circle's line; what would lie over the line is cut off, as if the arrow were under it.
  const foot = Math.sqrt(Math.max(0, at.r ** 2 - (base / 2) ** 2));
  g.save();
  g.beginPath();
  g.arc(at.x, at.y, at.r - line / 2 + 0.5, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = hurts && hudAlarm_drain(f.time) ? hudDraw_CONFIG.colors.emergency : f.ink;
  hudDraw_arrow(g, at.x, at.y, angle + Math.PI / 2, foot - base * arrowRatio, foot, base);
  g.fill();
  g.restore();
  if (!alone) return;
  g.strokeStyle = hurts && hudAlarm_drain(f.time) ? hudDraw_CONFIG.colors.emergency : f.ink;
  g.lineWidth = line;
  g.beginPath();
  g.arc(at.x, at.y, at.r, 0, Math.PI * 2);
  g.stroke();
}
