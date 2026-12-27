// @file The solar system map (helmet, or inside a ship or dome): on foot the system curve with suns, planets (empty circles cut
// out of the curve), moons, crew in space (hexagons), and the CB curve under it, the current body filled and joined to it; inside, the same
// bodies seen from above on thin orbits (hudChart says where everything goes, hudShift how far the change is). And the
// battery, oxygen and jet propellant dots, on whichever of the two curves is black.
import type { HudChart, HudChartCircle, HudChartPoint } from './hudChart';
import { hudAlarm_drain } from './hudAlarm';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_above, hudDraw_along, hudDraw_arcAt, hudDraw_blink, hudDraw_hexPath, hudDraw_pie, hudDraw_yAt } from './hudDraw';
import type { HudView, HudViewSystem } from './hudView';

/** How far what belongs to the curves has gone: the line to the CB curve, and the two curves, wiped (0 whole … 1 gone). */
export interface HudSystemGone {
  line: number;
  curves: number;
}

/** The ends of the line along which the ship points (hudTravel_line). */
export type HudSystemHeading = [HudChartPoint, HudChartPoint] | null;

/** Where the system curve is not drawn; `both`: nor the CB curve (a broken map shows nothing but its grid). */
export type HudSystemHole = HudChartCircle & { both?: boolean };

export function hudSystem_draw(f: HudDrawFrame, system: HudViewSystem, chart: HudChart, gone: HudSystemGone, extraHoles: HudSystemHole[], heading: HudSystemHeading): void {
  const g = f.g;
  const s = hudDraw_CONFIG.system;
  const line = hudDraw_CONFIG.lines.main * chart.scale;
  const c = f.curves;
  const placed = chart.bodies;
  const holes: HudSystemHole[] = [...extraHoles, ...placed.filter((p) => p.onLine).map((p) => ({ x: p.x, y: p.y, r: p.r + line / 2 }))];
  const main = hudDraw_above(f, f.paper, 'white', chart.spread);
  const back = hudDraw_above(f, f.ink, 'black', chart.spread);
  if (chart.spread > 0) hudSystem_orbits(f, chart, main, heading);

  // The CB curve, then the system curve with the circles cut out.
  for (const [radius, color, cut] of [[c.r, f.ink, holes.filter((h) => h.both)], [c.system, f.paper, holes]] as const) {
    g.save();
    g.beginPath();
    g.rect(0, 0, f.w, f.h);
    for (const h of cut) {
      g.moveTo(h.x + h.r, h.y);
      g.arc(h.x, h.y, h.r, 0, Math.PI * 2);
    }
    g.clip('evenodd');
    hudSystem_curve(f, radius, color, gone.curves);
    g.restore();
  }

  for (const sun of chart.suns) {
    hudSystem_sunHole(g, sun, line);
    g.fillStyle = main;
    g.beginPath();
    g.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
    g.fill();
  }

  // The current body joined down (or up) to the CB curve, then every body.
  const current = placed.find((p) => p.body.current);
  if (current && gone.line < 1) {
    const y = c.cy - Math.sqrt(Math.max(0, c.r * c.r - (current.x - c.cx) ** 2));
    g.strokeStyle = f.ink;
    g.lineWidth = line;
    g.beginPath();
    g.moveTo(current.x, current.y + (y - current.y) * gone.line);
    g.lineTo(current.x, y);
    g.stroke();
  }
  for (const p of placed) {
    // From above, the hexagon standing on a body is there instead of it.
    if (p.body.current && chart.spread >= 1) continue;
    g.globalAlpha = p.body.current ? 1 - chart.spread : 1;
    if (p.body.current) {
      g.fillStyle = back;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    } else if (p.body.crew.length) hudDraw_pie(g, p.x, p.y, p.r, p.body.crew);
    g.strokeStyle = main;
    g.lineWidth = line;
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (chart.ship) hudSystem_hex(f, chart.ship.x, chart.ship.y, hudDraw_CONFIG.chart.hexSize * chart.scale, 0, back, main, chart.spread, chart.scale);

  // Crew flying in space: hexagons after the last planet, pointing along the curve; from above, the ship says it.
  if (chart.spread >= 1) return;
  const last = placed.filter((p) => p.onLine).reduce((min, p) => Math.min(min, hudDraw_arcAt(c, c.system, p.x) - p.r), hudDraw_arcAt(c, c.system, f.w * (1 - s.spanEndRight)));
  system.inSpace.forEach((color, i) => {
    const at = hudDraw_along(c, c.system, last - s.spaceGap * (i + 1));
    hudSystem_hex(f, at.x, at.y, s.spaceSize, at.angle, color, f.paper, 1 - chart.spread);
  });
}

function hudSystem_hex(f: HudDrawFrame, x: number, y: number, r: number, turn: number, color: string, outline: string, opacity: number, scale = 1): void {
  const g = f.g;
  g.globalAlpha = opacity;
  hudDraw_hexPath(g, x, y, r, turn);
  g.fillStyle = color;
  g.fill();
  if (hudDraw_CONFIG.lines.hex > 0) {
    g.strokeStyle = outline;
    g.lineWidth = hudDraw_CONFIG.lines.hex * scale;
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** One of the two curves, wiped clockwise as far as `gone`: its edge is a radius of the curve. */
function hudSystem_curve(f: HudDrawFrame, radius: number, color: string, gone: number): void {
  if (gone >= 1) return;
  const g = f.g;
  const c = f.curves;
  // From where it enters the screen to where it leaves it.
  const half = Math.asin(Math.min(1, (f.w / 2 + hudDraw_CONFIG.lines.main) / radius));
  g.lineWidth = hudDraw_CONFIG.lines.main;
  g.strokeStyle = color;
  g.beginPath();
  g.arc(c.cx, c.cy, radius, -Math.PI / 2 - half + 2 * half * gone, -Math.PI / 2 + half);
  g.stroke();
}

/** The planets' orbits round the suns and the moons' round their planets, and the line along which the ship points: thin, cut where a body is. */
function hudSystem_orbits(f: HudDrawFrame, chart: HudChart, color: string, heading: HudSystemHeading): void {
  const g = f.g;
  g.save();
  g.globalAlpha = hudDraw_CONFIG.chart.orbitOpacity * chart.spread;
  g.strokeStyle = color;
  g.lineWidth = hudDraw_CONFIG.lines.thin;
  for (const p of chart.bodies) {
    const { x, y } = p.parent < 0 ? chart.center : chart.bodies[p.parent];
    g.beginPath();
    g.arc(x, y, Math.hypot(p.x - x, p.y - y), 0, Math.PI * 2);
    g.stroke();
  }
  if (heading) {
    g.beginPath();
    g.moveTo(heading[0].x, heading[0].y);
    g.lineTo(heading[1].x, heading[1].y);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out';
  for (const p of chart.bodies) {
    if (p.body.current) continue;
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Clears what is under a sun, a line's width around it. */
function hudSystem_sunHole(g: CanvasRenderingContext2D, sun: HudChartCircle, line: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(sun.x, sun.y, sun.r + line, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The suns' gaps in a piece painted under the map on a canvas of its own (the ambient sensor). */
export function hudSystem_sunHoles(f: HudDrawFrame, chart: HudChart): void {
  for (const sun of chart.suns) hudSystem_sunHole(f.g, sun, hudDraw_CONFIG.lines.main);
}

/** Where the map can be: the view's width, down to the curves' ends or the lowest body or orbit. */
export function hudSystem_box(f: Omit<HudDrawFrame, 'g'>, chart: HudChart, heading: HudSystemHeading): { x: number; y: number; w: number; h: number } {
  const line = hudDraw_CONFIG.lines.main;
  const { spread } = chart;
  const lows = [...chart.bodies, ...chart.suns].map((p) => p.y + p.r);
  if (spread < 1) lows.push(hudDraw_yAt(f.curves, f.curves.r, 0));
  if (spread > 0) lows.push(...chart.bodies.map((p) => {
    const base = p.parent < 0 ? chart.center : chart.bodies[p.parent];
    return base.y + Math.hypot(p.x - base.x, p.y - base.y);
  }));
  if (chart.ship) lows.push(chart.ship.y);
  if (heading) lows.push(heading[0].y, heading[1].y);
  return { x: 0, y: 0, w: f.w, h: Math.max(1, Math.min(f.full, Math.max(...lows) + line * 2 + hudDraw_CONFIG.system.spaceSize)) };
}

/** Everything the map's picture depends on, as text: places to the canvas pixel (`ratio` of them per HUD pixel), as bodies always move a little. */
export function hudSystem_key(system: HudViewSystem, chart: HudChart, gone: HudSystemGone, heading: HudSystemHeading, ratio: number): string {
  const hudSystem_round = (...values: number[]) => values.map((v) => Math.round(v * ratio)).join();
  const bodies = chart.bodies.map((p) => `${hudSystem_round(p.x, p.y, p.r)},${p.body.current},${p.body.crew}`);
  const suns = chart.suns.map((p) => hudSystem_round(p.x, p.y, p.r));
  return `${chart.spread}|${Object.values(gone)}|${suns.join(' ')}|${chart.ship ? hudSystem_round(chart.ship.x, chart.ship.y) : ''}|${heading ? hudSystem_round(heading[0].x, heading[0].y, heading[1].x, heading[1].y) : ''}|${system.inSpace}|${bodies.join(' ')}`;
}

/** Shades a blinking dot goes through: enough to look smooth, few enough not to paint every frame. */
const BLINK_STEPS = 24;

/** Everything the dots' picture depends on, as text. */
export function hudSystem_dotsKey(view: HudView, time: number): string {
  const a = hudDraw_CONFIG.indicators;
  const hudSystem_shade = (period: number) => Math.round(hudDraw_blink(time, period) * BLINK_STEPS);
  const hudSystem_count = (value: number | null, count: number) => (value === null ? -1 : Math.ceil(value * count - 1e-6));
  const slow = view.battery !== null || view.oxygenBlink ? hudSystem_shade(a.slowBlink) : 0;
  const { temperature } = view.drains;
  const oxygen = view.drains.oxygen || view.oxygenLow;
  return `${oxygen}|${temperature}|${(oxygen || temperature) && hudAlarm_drain(time)}|${hudSystem_count(view.battery, a.batteryCount)}|${hudSystem_count(view.oxygen, a.oxygenCount)}|${hudSystem_count(view.jet, a.propellantCount)}|${view.oxygenBlink}|${slow}|${view.jetBlink ? hudSystem_shade(a.fastBlink) : ''}`;
}

/** The dots sit on the black curve of the two, where their colors read best: by day the CB's (the lower one), at night the system's (the upper one). */
function hudSystem_dotsCurve(f: Pick<HudDrawFrame, 'curves' | 'night'>): number {
  return f.night ? f.curves.system : f.curves.r;
}

/** Where the dots can be, all of them left. */
export function hudSystem_dotsBox(f: Pick<HudDrawFrame, 'curves' | 'night'>): { x: number; y: number; w: number; h: number } {
  const c = f.curves;
  const r = hudSystem_dotsCurve(f);
  const a = hudDraw_CONFIG.indicators;
  const pad = a.circleRadius + 2;
  const reach = a.spacing * Math.max(a.batteryCount, a.oxygenCount + a.propellantCount) + pad;
  const top = c.cy - r - pad;
  return { x: c.cx - reach, y: top, w: reach * 2, h: hudDraw_along(c, r, reach).y + pad - top };
}

/** Battery from the middle rightward; oxygen leftward, then the jet propellant right after its last dot. One dot per 1/count left. */
export function hudSystem_dots(f: HudDrawFrame, view: HudView): void {
  const a = hudDraw_CONFIG.indicators;
  const colors = hudDraw_CONFIG.colors;
  const slow = hudDraw_blink(f.time, a.slowBlink);
  const fast = hudDraw_blink(f.time, a.fastBlink);
  const hudSystem_row = (value: number | null, count: number, own: string, from: number, dir: number, ownBlink: number, drain = false): number => {
    // Its lack is costing health, or soon will (oxygen): its whole row flashes red.
    if (drain && !hudAlarm_drain(f.time)) return count;
    const [color, blink] = drain ? [colors.emergency, 1] : [own, ownBlink];
    if (drain) value = 1;
    if (value === null) return 0;
    const n = Math.ceil(Math.max(0, Math.min(1, value)) * count - 1e-6);
    for (let i = 0; i < n; i++) {
      const at = hudDraw_along(f.curves, hudSystem_dotsCurve(f), dir * (from + i * a.spacing));
      f.g.globalAlpha = i === n - 1 ? blink : 1;
      f.g.fillStyle = color;
      f.g.beginPath();
      f.g.arc(at.x, at.y, a.circleRadius, 0, Math.PI * 2);
      f.g.fill();
    }
    f.g.globalAlpha = 1;
    return n;
  };
  // One evenly spaced row with no gaps: battery from half a step right of the middle; oxygen from half a step left; the
  // jet right after the oxygen left.
  hudSystem_row(view.battery, a.batteryCount, colors.battery, a.spacing / 2, 1, slow, view.drains.temperature); // the suit neither warms nor cools without it
  const oxygen = hudSystem_row(view.oxygen, a.oxygenCount, colors.oxygen, a.spacing / 2, -1, view.oxygenBlink ? slow : 1, view.drains.oxygen || view.oxygenLow);
  hudSystem_row(view.jet, a.propellantCount, colors.jet, a.spacing / 2 + oxygen * a.spacing, -1, view.jetBlink ? fast : 1);
}
