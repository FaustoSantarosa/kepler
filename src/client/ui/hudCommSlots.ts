// @file Which comm bars there are and where, while they move: one per member outside, longest name first, after one twice as wide per ship or dome with a player in it, which swallows the bars of whoever gets in and gives them back when they get out.
import { hudDraw_CONFIG, hudDraw_FONT } from './hudDraw';
import { hudGlyph_version } from './hudGlyph';
import { hudShift_easeOut } from './hudShift';
import type { HudView, HudViewComm, HudViewPlace } from './hudView';

/** Not drawn for this long (seconds): bars are put in place at once. */
const STALE = 1;

interface Shape {
  x: number;
  w: number;
  /** The label's height. */
  h: number;
}

/** A little hexagon in a shared bar's label, a plus for an alien: `size` 0..1 as it comes and goes. */
export interface HudCommSlotsHexagon {
  id: number;
  color: string;
  alien: boolean;
  size: number;
}

export interface HudCommSlotsBar extends Shape {
  /** Whose bar: a member's, or a place's with everyone in it. */
  entry?: HudViewComm;
  place?: HudViewPlace;
  members: HudViewComm[];
  hexagons: HudCommSlotsHexagon[];
}

interface Slot {
  entry?: HudViewComm;
  place?: HudViewPlace;
  from: Shape;
  to: Shape;
  start: number;
  /** On its way into a place's bar: gone once there. */
  ghost: boolean;
  hexagons: Map<number, { color: string; alien: boolean; from: number; to: number; start: number }>;
}

const slots = new Map<string, Slot>();
let last = -Infinity;
let ruler: CanvasRenderingContext2D | null = null;
let widths = { font: '', of: new Map<string, number>() };

/** A bold label's length. */
export function hudCommSlots_text(text: string): number {
  const font = `700 ${hudDraw_CONFIG.comm.font}px ${hudDraw_FONT}`;
  const key = `${font}|${hudGlyph_version()}`;
  if (widths.font !== key) widths = { font: key, of: new Map() };
  const known = widths.of.get(text);
  if (known !== undefined) return known;
  ruler ??= document.createElement('canvas').getContext('2d');
  if (!ruler) return 0;
  ruler.font = font;
  const width = ruler.measureText(text).width;
  widths.of.set(text, width);
  return width;
}

/** How much of the label a hexagon takes. */
export function hudCommSlots_hexagonStep(): number {
  const c = hudDraw_CONFIG.comm;
  return c.hexRadius * 2 + c.hexGap;
}

function hudCommSlots_share(start: number, time: number): number {
  return hudShift_easeOut((time - start) / Math.max(0.01, hudDraw_CONFIG.comm.mergeSeconds));
}

function hudCommSlots_shape(slot: Slot, time: number): Shape {
  const t = hudCommSlots_share(slot.start, time);
  const { from, to } = slot;
  return { x: from.x + (to.x - from.x) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t };
}

/** Sends a bar somewhere, from where it is (or from `from`, when it is new). */
function hudCommSlots_send(key: string, to: Shape, time: number, from: Shape | null, ghost = false): Slot {
  let slot = slots.get(key);
  if (!slot) {
    slot = { from: from ?? to, to, start: from ? time : -Infinity, ghost, hexagons: new Map() };
    slots.set(key, slot);
  } else if (Math.abs(slot.to.x - to.x) + Math.abs(slot.to.w - to.w) + Math.abs(slot.to.h - to.h) > 0.01) Object.assign(slot, { from: hudCommSlots_shape(slot, time), to, start: time });
  slot.ghost = ghost;
  return slot;
}

/** Once a frame: the bars in drawing order (those of whoever is coming or going under the shared ones), and whether any moves. */
export function hudCommSlots_of(v: Pick<HudView, 'comm' | 'places'>, time: number): { bars: HudCommSlotsBar[]; moving: boolean } {
  const c = hudDraw_CONFIG.comm;
  if (time - last > STALE || time < last) slots.clear();
  last = time;
  const first = slots.size === 0;
  const byId = new Map(v.comm.map((entry) => [entry.id, entry]));
  const places = v.places.map((place) => ({ place, members: place.members.flatMap((id) => byId.get(id) ?? []) })).filter((p) => p.members.length > 0);
  const within = new Set(places.flatMap((p) => p.members.map((m) => m.id)));
  /** Where everyone was a frame ago: whoever comes out of a place's bar starts there. */
  const before = new Map([...slots].map(([key, slot]) => [key, { slot, shape: hudCommSlots_shape(slot, time) }]));
  const hudCommSlots_label = (length: number) => length + c.labelPad * 2;
  let x = hudDraw_CONFIG.layout.margin;

  for (const { place, members } of places) {
    const key = `place${place.id}`;
    const length = Math.max(hudCommSlots_text(place.title), hudCommSlots_text(place.second));
    const to = { x, w: c.width * 2, h: hudCommSlots_label(length) + (members.length + place.aliens.length) * hudCommSlots_hexagonStep() + c.hexPad };
    // A new one grows out of the bar of the first player in it.
    const founder = before.get(`member${members[0].id}`);
    const slot = hudCommSlots_send(key, to, time, founder?.shape ?? null);
    if (!before.has(key)) slots.delete(`member${members[0].id}`);
    slot.place = place;
    const marks = [...members.map((m) => ({ id: m.id, color: m.color, alien: false })), ...place.aliens.map((a) => ({ ...a, alien: true }))];
    for (const [id, hexagon] of slot.hexagons) if (hexagon.to === 1 && !marks.some((m) => m.id === id)) Object.assign(hexagon, { from: hudCommSlots_share(hexagon.start, time), to: 0, start: time });
    for (const { id, color, alien } of marks) {
      const hexagon = slot.hexagons.get(id);
      if (!hexagon || hexagon.to === 0) slot.hexagons.set(id, { color, alien, from: 0, to: 1, start: first ? -Infinity : time });
    }
    for (const member of members) {
      const own = slots.get(`member${member.id}`);
      if (own) hudCommSlots_send(`member${member.id}`, { x: x + c.width / 2, w: c.width, h: Math.min(to.h, own.to.h) }, time, null, true);
    }
    x += to.w + c.gap;
  }

  const singles = v.comm.filter((entry) => !within.has(entry.id)).map((entry) => ({ entry, text: hudCommSlots_text(entry.name) })).sort((a, b) => b.text - a.text);
  for (const { entry, text } of singles) {
    let from: Shape | null = null;
    for (const [key, { slot, shape }] of before) {
      if (!slot.place || (slot.hexagons.get(entry.id)?.to !== 1 && !slot.place.members.includes(entry.id))) continue;
      // The bar of a place no player is in any more turns back into its first player's.
      const closing = !places.some((p) => `place${p.place.id}` === key);
      from = closing && slot.place.members[0] === entry.id ? shape : { x: shape.x + (shape.w - c.width) / 2, w: c.width, h: Math.min(shape.h, hudCommSlots_label(text)) };
    }
    hudCommSlots_send(`member${entry.id}`, { x, w: c.width, h: hudCommSlots_label(text) }, time, from).entry = entry;
    x += c.width + c.gap;
  }

  const shared: HudCommSlotsBar[] = [];
  const single: HudCommSlotsBar[] = [];
  let moving = false;
  for (const [key, slot] of [...slots]) {
    const done = hudCommSlots_share(slot.start, time) >= 1;
    const gone = slot.place ? !places.some((p) => p.place.id === slot.place?.id) : slot.ghost ? done : !byId.has(slot.entry?.id ?? -1);
    if (gone) {
      slots.delete(key);
      continue;
    }
    moving ||= !done;
    const hexagons: HudCommSlotsHexagon[] = [];
    for (const [id, h] of [...slot.hexagons]) {
      const t = hudCommSlots_share(h.start, time);
      if (h.to === 0 && t >= 1) slot.hexagons.delete(id);
      else hexagons.push({ id, color: h.color, alien: h.alien, size: h.from + (h.to - h.from) * t });
      moving ||= t < 1;
    }
    const members = slot.place?.members.flatMap((id) => byId.get(id) ?? []) ?? [];
    const entry = slot.entry && (byId.get(slot.entry.id) ?? slot.entry);
    (slot.place ? shared : single).push({ ...hudCommSlots_shape(slot, time), entry, place: slot.place, members, hexagons });
  }
  return { bars: [...single, ...shared], moving };
}
