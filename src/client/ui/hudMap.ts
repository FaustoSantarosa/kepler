// @file The surface map (helmet, drawn over the system map): the body around the player, every cell once at its true
// distance and direction, at a fixed cell size (map.cell) and set a little apart (map.apart: 1 = cells may touch), turned
// so the player's facing is up; the circle crops it.
// Cell shade = what is over it (hole none, sea the grid's color, then clear < cloud < rain < storm); crew, robots and
// the ship marked; those outside the circle sit on the ring, in their direction; the north arrow. Broken: the circle in
// emergency red, the bare grid, and ERROR where the player would be.
import { hudAlarm_swell, hudAlarm_waves } from './hudAlarm';
import type { HudDrawCurves, HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_arrow, hudDraw_error, hudDraw_hexPath, hudDraw_mapCenter } from './hudDraw';
import type { HudViewAlarm, HudViewMap } from './hudView';

export interface HudMapPlace {
  x: number;
  y: number;
  r: number;
}

const SQRT3 = Math.sqrt(3);

/** Where the map is: its center on the CB curve, clear of the screen's edges. */
export function hudMap_at(curves: HudDrawCurves): HudMapPlace {
  const center = hudDraw_mapCenter(curves);
  return { x: center, y: center, r: Math.max(10, center - hudDraw_CONFIG.layout.margin) };
}

/** Pixels per step on the map. */
function hudMap_step(): number {
  return Math.max(1, hudDraw_CONFIG.map.cell) * Math.max(1, hudDraw_CONFIG.map.apart);
}

/** Steps from the center a circle of radius r needs to be full to its edge: one more for the cells the circle cuts. */
export function hudMap_reach(r: number): number {
  return Math.ceil(r / hudMap_step()) + 1;
}

/** Everything the map's picture depends on, as text (but the arrow's spin). Places follow from the player's cell (the first) and the body (the last one's place tells its size). */
export function hudMap_key(map: HudViewMap): string {
  return `${map.turn.toFixed(4)}|${map.north?.toFixed(3)}|${map.pole}|${map.broken}|${map.me}${map.meAlarm ?? ''}|${map.offMap.map((o) => `${o.angle.toFixed(3)}${o.color}${o.alarm ?? ''}`)}|${map.cells.at(-1)?.x.toFixed(2)}|${map.cells.map((c) => `${c.cell}${c.kind}${c.mark}${c.alarm ?? ''}`).join(' ')}`;
}

/** The north arrow moves by itself: no gravity to tell by, or near a pole. */
export function hudMap_spins(map: HudViewMap): boolean {
  return !map.broken && (map.north === null || map.pole);
}

/** Someone marked beats (hudAlarm): the marks are painted every frame. */
export function hudMap_alarmed(map: HudViewMap): boolean {
  return !map.broken && (!!map.meAlarm || map.offMap.some((o) => o.alarm) || map.cells.some((c) => c.alarm));
}

/** How far marks on the ring reach outside it. */
export function hudMap_overhang(map: HudViewMap): number {
  const m = hudDraw_CONFIG.map;
  const a = hudDraw_CONFIG.alarm;
  const mark = Math.max(m.offMap, m.markMin, (m.cell / SQRT3) * m.markScale);
  return mark + (hudMap_alarmed(map) ? Math.max(a.mapRadius, mark * a.mapSwell) : 0) + hudDraw_CONFIG.lines.hex + hudDraw_CONFIG.lines.main;
}

/** Marks left out: that hexagon is on its way between the maps (hudTravel). `ship` when the player is in it: their own too. */
export type HudMapHide = { me: boolean; ship: boolean };

/** Draws the map; returns the drawing of its north arrow and marks (crew, ship, the player), done last, over everything it crosses. */
export function hudMap_draw(f: HudDrawFrame, map: HudViewMap, at: HudMapPlace, hide: HudMapHide): (over: HudDrawFrame) => void {
  const g = f.g;
  const m = hudDraw_CONFIG.map;
  const lines = hudDraw_CONFIG.lines;
  const step = hudMap_step();
  const hex = Math.max(1, m.cell) / SQRT3;
  const inside = at.r - lines.main / 2 - hex;
  const cos = Math.cos(map.turn);
  const sin = Math.sin(map.turn);
  // The map's y grows up: the screen's grows down.
  const hudMap_place = (x: number, y: number): [number, number] => [at.x + (x * cos - y * sin) * step, at.y - (x * sin + y * cos) * step];

  const shade: Record<string, number> = { clear: m.clear, cloud: m.cloud, rain: m.rain, storm: m.storm };
  const marks: { x: number; y: number; turn: number; sides: number; color: string; alarm?: HudViewAlarm }[] = [];
  const mine = map.cells[0];
  const rim: { angle: number; color: string; alarm?: HudViewAlarm }[] = map.broken ? [] : [...map.offMap];
  g.save();
  g.beginPath();
  g.arc(at.x, at.y, at.r, 0, Math.PI * 2);
  g.clip();
  for (const cell of map.cells) {
    const [x, y] = hudMap_place(cell.x, cell.y);
    const seen = cell.mark && !(hide.ship && cell.mark === 'ship') && cell.kind !== 'storm' && !map.broken;
    const away = Math.hypot(x - at.x, y - at.y);
    // Whoever stands on a cell the circle cuts or leaves out goes on the ring.
    if (seen && away > inside) rim.push({ angle: Math.atan2(x - at.x, at.y - y), color: cell.mark, alarm: cell.alarm });
    if (away > at.r + hex) continue;
    const turn = -map.turn - cell.turn;
    hudDraw_hexPath(g, x, y, hex, turn, cell.sides);
    if (map.broken) {
      // nothing but the grid
    } else if (cell.kind === 'sea') {
      g.globalAlpha = m.sea;
      g.fillStyle = f.paper;
      g.fill();
    } else if (cell.kind !== 'hole') {
      g.globalAlpha = shade[cell.kind] ?? m.clear;
      g.fillStyle = f.ink;
      g.fill();
    }
    g.globalAlpha = lines.gridOpacity;
    g.strokeStyle = f.paper;
    g.lineWidth = lines.thin;
    g.stroke();
    if (seen && away <= inside) marks.push({ x, y, turn, sides: cell.sides, color: cell.mark, alarm: cell.alarm });
  }
  g.restore();
  g.strokeStyle = map.broken ? hudDraw_CONFIG.colors.emergency : f.paper;
  g.lineWidth = lines.main;
  g.beginPath();
  g.arc(at.x, at.y, at.r, 0, Math.PI * 2);
  g.stroke();
  if (map.broken) return (over) => hudDraw_error(over.g, at.x, at.y, 'center');
  const size = hudMap_markSize();
  return (over) => {
    hudMap_arrow(over, map, at);
    for (const mark of marks) hudMap_mark(over, mark.x, mark.y, size, mark.turn, mark.color, mark.sides, mark.alarm);
    if (!hide.me) hudMap_mark(over, at.x, at.y, size, -map.turn - (mine?.turn ?? 0), map.me, mine?.sides, map.meAlarm && 'air'); // the player's own beats, without waves: those are the health bar's
    for (const r of rim) hudMap_mark(over, at.x + Math.sin(r.angle) * at.r, at.y - Math.cos(r.angle) * at.r, m.offMap, r.angle, r.color, 6, r.alarm);
  };
}

function hudMap_markSize(): number {
  const m = hudDraw_CONFIG.map;
  return Math.max(m.markMin, (Math.max(1, m.cell) / SQRT3) * m.markScale);
}

/** Where a mark is on the map (`me`: the player's, in the middle; else the ship's, maybe on the ring), its size and turn. */
export function hudMap_markAt(map: HudViewMap | null, at: HudMapPlace, me: boolean): { x: number; y: number; r: number; turn: number } {
  const middle = { x: at.x, y: at.y, r: hudMap_markSize(), turn: map ? -map.turn - (map.cells[0]?.turn ?? 0) : 0 };
  const cell = me ? undefined : map?.cells.find((c) => c.mark === 'ship');
  if (!map || !cell) return middle;
  const x = (cell.x * Math.cos(map.turn) - cell.y * Math.sin(map.turn)) * hudMap_step();
  const y = -(cell.x * Math.sin(map.turn) + cell.y * Math.cos(map.turn)) * hudMap_step();
  const away = Math.hypot(x, y);
  if (away <= at.r - hudDraw_CONFIG.lines.main / 2 - Math.max(1, hudDraw_CONFIG.map.cell) / SQRT3) return { ...middle, x: at.x + x, y: at.y + y, turn: -map.turn - cell.turn };
  return { x: at.x + (x / away) * at.r, y: at.y + (y / away) * at.r, r: hudDraw_CONFIG.map.offMap, turn: Math.atan2(x, -y) };
}

/** A marked cell, a hexagon (or pentagon) outlined in paper (lines.hex; 0 = none) in a crew member's or robot's color; the ship is paper outlined in ink. In alarm it beats; hurt, it sends waves. */
export function hudMap_mark(f: HudDrawFrame, x: number, y: number, radius: number, turn: number, mark: string, sides = 6, alarm: HudViewAlarm = '', outline = hudDraw_CONFIG.lines.hex): void {
  const g = f.g;
  const a = hudDraw_CONFIG.alarm;
  if (alarm === 'hurt') hudAlarm_waves(f, a.mapRadius, (out) => hudDraw_hexPath(g, x, y, radius + out, turn, sides));
  const ship = mark === 'ship';
  hudDraw_hexPath(g, x, y, alarm ? radius * (1 + a.mapSwell * hudAlarm_swell(f.beats)) : radius, turn, sides);
  g.fillStyle = ship ? f.paper : mark;
  g.fill();
  if (outline <= 0) return;
  g.strokeStyle = ship ? f.ink : f.paper;
  g.lineWidth = outline;
  g.stroke();
}

/**
 * The north arrow inside the ring, tip outward, half a line's width clear of it: map.arrow = its base, map.arrowRatio = height / base.
 * No gravity worth the name: half size (anchored at its tip), going round once every spinSeconds. Near a pole:
 * turning fast and at random.
 */
function hudMap_arrow(f: HudDrawFrame, map: HudViewMap, at: HudMapPlace): void {
  const m = hudDraw_CONFIG.map;
  const g = f.g;
  let angle: number;
  let size = m.arrow;
  if (map.north === null) {
    angle = ((f.time / m.spinSeconds) % 1) * Math.PI * 2;
    size /= 2;
  } else if (map.pole) {
    const t = f.time * 3;
    angle = Math.sin(t * 1.7) * 2.3 + Math.sin(t * 4.1 + 1) * 1.4 + Math.sin(t * 9.3 + 2) * 0.7;
  } else angle = map.north;
  const tip = at.r - hudDraw_CONFIG.lines.main;
  g.fillStyle = f.paper;
  hudDraw_arrow(g, at.x, at.y, angle, tip, tip - size * m.arrowRatio, size);
  g.fill();
}
