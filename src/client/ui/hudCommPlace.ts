// @file The comm bar everyone in a ship or dome shares, twice as wide: what its robots and NPCs say rolls through its left half, one line after another, after what its robots' next builds need; the players' voices are waves on one axis in its right half; its label has a hexagon per member over two lines (the ship's crew and its captain).
import { hudAlarm_swell, hudAlarm_waves } from './hudAlarm';
import { hudCommParts_after, hudCommParts_box, hudCommParts_broken, hudCommParts_error, hudCommParts_needs, hudCommParts_wave, hudCommParts_SILENT } from './hudCommParts';
import type { HudCommSlotsBar } from './hudCommSlots';
import { hudCommSlots_hexagonStep } from './hudCommSlots';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_FONT, hudDraw_hexPath } from './hudDraw';

/** Lines waiting to roll at most: older news is dropped. */
const MOST_LINES = 4;
/** Between a line's end and the next one's beginning (pixels). */
const LINE_GAP = 24;

interface Line {
  text: string;
  color: string;
  length: number;
  /** When its beginning comes in, at the top (seconds). */
  start: number;
}

interface Ticker {
  lines: Line[];
  /** The last thing each member said, by id. */
  heard: Map<number, number>;
}

const tickers = new Map<number, Ticker>();

/** Forgets what was said in places whose bar is gone. */
export function hudCommPlace_keep(ids: readonly number[]): void {
  for (const id of tickers.keys()) if (!ids.includes(id)) tickers.delete(id);
}

/** Once a frame: takes in what was said in a place; whether anything of it is still rolling. */
export function hudCommPlace_listen(bar: HudCommSlotsBar, time: number, measure: (text: string) => number): boolean {
  if (!bar.place) return false;
  const c = hudDraw_CONFIG.comm;
  const speed = Math.max(1, c.tickerSpeed);
  let ticker = tickers.get(bar.place.id);
  if (!ticker || ticker.lines.some((line) => line.start > time + 600)) tickers.set(bar.place.id, (ticker = { lines: [], heard: new Map() }));
  ticker.lines = ticker.lines.filter((line) => time - line.start < (line.length + c.wave) / speed);
  for (const member of bar.members) {
    if (!member.npc || !member.text || ticker.heard.get(member.id) === member.said) continue;
    ticker.heard.set(member.id, member.said);
    const before = ticker.lines[ticker.lines.length - 1];
    if (ticker.lines.filter((line) => line.start > time).length >= MOST_LINES) continue;
    ticker.lines.push({ text: member.text, color: member.color, length: measure(member.text), start: before ? Math.max(time, before.start + (before.length + LINE_GAP) / speed) : time });
  }
  return ticker.lines.length > 0;
}

/** Whether its picture moves by itself. */
export function hudCommPlace_moves(bar: HudCommSlotsBar): boolean {
  return bar.members.some((m) => !!m.alarm || (!m.npc && m.level > hudCommParts_SILENT));
}

/** The wave part's length: shorter in a low window, so that the label ends above the walking keys' three rows; at least a third. */
function hudCommPlace_wave(f: HudDrawFrame, bar: HudCommSlotsBar, top: number): number {
  const { comm, keys, layout } = hudDraw_CONFIG;
  const free = f.h - layout.margin - (keys.size + keys.gap) * 3 - top - comm.labelGap - bar.h;
  return Math.max(comm.wave / 3, Math.min(comm.wave, free));
}

/** `heard`: the player's own receiver works; else a short bar with ERROR, all in emergency red, and no alarms. */
export function hudCommPlace_draw(f: HudDrawFrame, bar: HudCommSlotsBar, top: number, heard: boolean): void {
  if (!bar.place) return;
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  const wave = hudCommPlace_wave(f, bar, top);
  const barTop = heard ? top : top + wave - hudCommParts_broken();
  const red = hudDraw_CONFIG.colors.emergency;
  const labelTop = top + wave + c.labelGap;
  g.fillStyle = hudDraw_CONFIG.colors.ink;
  hudCommParts_box(g, bar.x, barTop, bar.w, top + wave - barTop, true);
  g.fill();
  hudCommParts_box(g, bar.x, labelTop, bar.w, bar.h, false);
  g.fill();
  if (heard) {
    g.save();
    hudCommParts_box(g, bar.x, top, bar.w, wave, true);
    g.clip();
    hudCommPlace_roll(f, bar, top, wave);
    // Silent ones first (one flat line, the captain's color), then whoever speaks.
    const players = bar.members.filter((m) => !m.npc).reverse().sort((a, b) => Number(a.level > hudCommParts_SILENT) - Number(b.level > hudCommParts_SILENT));
    for (const member of players) hudCommParts_wave(f, member, bar.x + bar.w * 0.75, top, member.color);
    g.restore();
  } else hudCommParts_error(g, bar.x + bar.w / 2, top + wave);
  g.save();
  hudCommParts_box(g, bar.x, labelTop, bar.w, bar.h, false);
  g.clip();
  // The text comes under the hexagons, and moves as they come and go.
  const under = labelTop + c.labelPad + c.hexPad + bar.hexagons.reduce((sum, h) => sum + h.size, 0) * hudCommSlots_hexagonStep();
  hudCommPlace_line(f, bar.place.title, bar.x + bar.w * 0.27, under, heard ? hudDraw_CONFIG.colors.paper : red);
  hudCommPlace_line(f, bar.place.second, bar.x + bar.w * 0.73, under, heard ? bar.place.secondColor : red);
  g.restore();
  hudCommPlace_hexagons(f, heard ? bar : { ...bar, members: [], hexagons: bar.hexagons.map((h) => ({ ...h, color: red })) }, labelTop + c.labelPad);
}

/** One of the label's lines, reading upward, its end at the top. */
function hudCommPlace_line(f: HudDrawFrame, text: string, x: number, top: number, color: string): void {
  const g = f.g;
  g.save();
  g.translate(x, top);
  g.rotate(-Math.PI / 2);
  g.fillStyle = color;
  g.font = `700 ${hudDraw_CONFIG.comm.font}px ${hudDraw_FONT}`;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(text, 0, 1);
  g.restore();
}

/** A plus per alien that came along, under one hexagon per member, one below the other, the captain's with a little black one inside: short of oxygen it beats; hurt, in emergency red and with waves (not the player's own: the health bar's are theirs). */
function hudCommPlace_hexagons(f: HudDrawFrame, bar: HudCommSlotsBar, top: number): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  const a = hudDraw_CONFIG.alarm;
  const x = bar.x + bar.w / 2;
  let y = top;
  for (const { id, color, alien, size } of bar.hexagons) {
    const member = bar.members.find((m) => m.id === id);
    const at = y + hudCommSlots_hexagonStep() * size * 0.5;
    y += hudCommSlots_hexagonStep() * size;
    const radius = c.hexRadius * size;
    if (alien) {
      const thick = radius * c.plus;
      g.fillStyle = color;
      g.fillRect(x - radius, at - thick / 2, radius * 2, thick);
      g.fillRect(x - thick / 2, at - radius, thick, radius * 2);
      continue;
    }
    if (member?.alarm === 'hurt' && !member.me) hudAlarm_waves(f, a.mapRadius, (out) => hudDraw_hexPath(g, x, at, radius + out, 0));
    hudDraw_hexPath(g, x, at, member?.alarm ? radius * (1 + a.mapSwell * hudAlarm_swell(f.beats)) : radius, 0);
    g.fillStyle = member?.alarm === 'hurt' ? hudDraw_CONFIG.colors.emergency : color;
    g.fill();
    if (id !== bar.place?.captain) continue;
    hudDraw_hexPath(g, x, at, radius * c.captain, 0);
    g.fillStyle = hudDraw_CONFIG.colors.ink;
    g.fill();
  }
}

/** What the robots inside need; past the gap, what was said, read upward and rolling down the left half, each line in its speaker's color. */
function hudCommPlace_roll(f: HudDrawFrame, bar: HudCommSlotsBar, top: number, wave: number): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  g.save();
  g.translate(bar.x + bar.w * 0.25, top + wave);
  g.rotate(-Math.PI / 2);
  hudCommParts_after(g, hudCommParts_needs(g, bar.members, wave), wave);
  g.font = `400 ${c.font}px ${hudDraw_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (const line of tickers.get(bar.place?.id ?? 0)?.lines ?? []) {
    if (line.start > f.time) continue;
    g.fillStyle = line.color;
    g.fillText(line.text, wave - (f.time - line.start) * c.tickerSpeed, 1);
  }
  g.restore();
}
