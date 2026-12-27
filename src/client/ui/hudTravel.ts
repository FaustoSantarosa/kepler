// @file The hexagon that goes from the surface map to the solar system map when the player gets into a ship or dome: along the curve, clockwise, to the body they are on (down to it, if a moon), and from then on with it; back the same way when they get out.
//
// It stands for the ship (from above: black, edged in white, with a small white one where it points: the farther out, the more along the orbits' plane), or for the player in a dome (their color). The surface map leaves that mark out meanwhile.
import type { HudChart, HudChartPoint } from './hudChart';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_above, hudDraw_hexPath } from './hudDraw';
import type { HudMapHide, HudMapPlace } from './hudMap';
import { hudMap_mark, hudMap_markAt } from './hudMap';
import { hudShift_of } from './hudShift';
import type { HudView } from './hudView';

export interface HudTravelPlace {
  x: number;
  y: number;
  r: number;
  turn: number;
  color: string;
  /** Its outline's width. */
  line: number;
  /** The map's way to its view from above, 0..1 (its colors). */
  spread: number;
  /** From its middle to the small hexagon that shows where the ship points (0, 0 in a dome). */
  tipX: number;
  tipY: number;
}

/** What it stands for: kept on the way out, when the player is in nothing any more. */
let ship = true;

/** In a ship, or just out of one (not a dome). */
export function hudTravel_isShip(): boolean {
  return ship;
}

/** Once a frame. */
export function hudTravel_note(v: HudView): void {
  if (v.inside) ship = v.inside === 'ship';
}

/** Which marks the surface map leaves out now. In the ship the player's own hexagon is under the ship's. */
export function hudTravel_hides(v: HudView, time: number): HudMapHide {
  const under = v.inside !== '' || hudShift_of('leave', time) > 0;
  return { ship: under && ship, me: ship ? v.inside === 'ship' : under };
}

/** Where it is now; null on foot. */
export function hudTravel_place(f: Omit<HudDrawFrame, 'g'>, v: HudView, chart: HudChart, map: HudMapPlace): HudTravelPlace | null {
  const going = hudShift_of('leave', f.time);
  if (!v.inside && going <= 0) return null;
  const color = ship ? 'ship' : (v.map?.me ?? '#ffffff');
  const size = hudDraw_CONFIG.chart.hexSize * chart.scale;
  const line = hudDraw_CONFIG.lines.hex * chart.scale;
  const tall = ship ? hudTravel_reach(size) : 0;
  const rest = { color, line, spread: chart.spread, tipX: chart.nose.x * tall, tipY: chart.nose.y * tall };
  // A point up, as the bodies it stands on are straight below the suns.
  if (chart.spread > 0 || !v.landed) return { ...chart.me, r: size, turn: 0, ...rest };
  const from = hudMap_markAt(v.map, map, !ship);
  const { cx, cy } = f.curves;
  const here = chart.bodies.find((p) => p.body.current);
  if (!here) return { ...from, ...rest };
  const planet = here.parent < 0 ? here : chart.bodies[here.parent];
  // One movement: along the curve and, if on a moon, its last part down.
  const drop = here.parent < 0 ? 0 : Math.max(0, Math.min(0.9, hudDraw_CONFIG.shift.dropShare));
  const travel = Math.min(1, going / (1 - drop));
  const down = drop > 0 ? Math.max(0, going - 1 + drop) / drop : 0;
  const a = { angle: Math.atan2(from.x - cx, cy - from.y), away: Math.hypot(from.x - cx, from.y - cy) };
  const b = { angle: Math.atan2(planet.x - cx, cy - planet.y), away: Math.hypot(planet.x - cx, planet.y - cy) };
  const angle = a.angle + (b.angle - a.angle) * travel;
  const away = a.away + (b.away - a.away) * travel;
  // The nearest way to one of its six turns.
  const sixth = Math.PI / 3;
  const turn = (from.turn - Math.round(from.turn / sixth) * sixth) * (1 - travel);
  return {
    x: cx + Math.sin(angle) * away, y: cy - Math.cos(angle) * away + (here.y - planet.y) * down,
    r: from.r + (size - from.r) * travel, turn, ...rest,
  };
}

/** How far the small hexagon is with the ship along the orbits' plane: `noseLength` hexagons. */
function hudTravel_reach(r: number): number {
  return hudDraw_CONFIG.chart.noseLength * r * 2;
}

export function hudTravel_box(at: HudTravelPlace): { x: number; y: number; w: number; h: number } {
  const reach = Math.max(at.r, at.spread > 0 && at.color === 'ship' ? hudTravel_reach(at.r) : 0) + hudDraw_CONFIG.lines.hex;
  return { x: at.x - reach, y: at.y - reach, w: reach * 2, h: reach * 2 };
}

/** The line through the ship's hexagon and the small one, its two ends where it meets the farthest planet's orbit, or the hexagons if they are farther out; null: none. */
export function hudTravel_line(at: HudTravelPlace | null, chart: HudChart): [HudChartPoint, HudChartPoint] | null {
  const long = at ? Math.hypot(at.tipX, at.tipY) : 0;
  if (!at || at.spread <= 0 || long < 0.5) return null;
  const [dx, dy] = [at.tipX / long, at.tipY / long];
  const { center } = chart;
  const orbit = Math.max(0, ...chart.bodies.filter((p) => p.onLine).map((p) => Math.hypot(p.x - center.x, p.y - center.y)));
  // Along the line from the ship: the point nearest to the suns, and from it to either crossing.
  const middle = (center.x - at.x) * dx + (center.y - at.y) * dy;
  const half = Math.sqrt(orbit ** 2 - (center.x - at.x - middle * dx) ** 2 - (center.y - at.y - middle * dy) ** 2);
  const [from, to] = Number.isNaN(half) ? [0, long] : [Math.min(0, middle - half), Math.max(long, middle + half)];
  return [{ x: at.x + dx * from, y: at.y + dy * from }, { x: at.x + dx * to, y: at.y + dy * to }];
}

export function hudTravel_draw(f: HudDrawFrame, at: HudTravelPlace): void {
  const { g } = f;
  const isShip = at.color === 'ship';
  const edge = hudDraw_above(f, isShip ? f.ink : f.paper, 'white', at.spread);
  // A ship's mark is paper edged in ink, a player's their color edged in paper.
  const colors = isShip ? { paper: hudDraw_above(f, f.paper, 'black', at.spread), ink: edge } : { paper: edge };
  hudMap_mark({ ...f, ...colors }, at.x, at.y, at.r, at.turn, at.color, 6, '', at.line);
  if (!isShip || at.spread <= 0) return;
  // As big as the inside of the ship's, so pointing square to the orbits it fills it.
  hudDraw_hexPath(g, at.x + at.tipX, at.y + at.tipY, Math.max(0, at.r - at.line / 2 / Math.cos(Math.PI / 6)), at.turn);
  g.globalAlpha = at.spread;
  g.fillStyle = edge;
  g.fill();
  g.globalAlpha = 1;
}
