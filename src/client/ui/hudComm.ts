// @file The comm system (helmet, or inside a ship or dome): one vertical bar per crew member (the player too), longest name first; those in
// a ship or dome share one (hudCommPlace), and hudCommSlots says where each bar is while they merge. The upper part
// shows a faked voice wave in the member's color (flat when silent; NPCs and robots roll what they said instead, robots after what their next build needs, always in sight); the
// lower part, its own background, the name rotated and aligned to the top. Both are always black, at night too. The
// bar's top corners and the label's bottom ones are round (comm.radius). Nothing comes from a member whose emitter is
// broken, nor from any other member when the player's own receiver is: that bar is as short as the ERROR it says, all in
// emergency red instead of their color, with no wave, needs, beat or alarm.
// A member short of oxygen beats; a hurt one is black on emergency red, beats and sends waves (hudAlarm).
import { hudAlarm_swell, hudAlarm_waves } from './hudAlarm';
import { hudCommParts_SILENT, hudCommParts_after, hudCommParts_box, hudCommParts_broken, hudCommParts_error, hudCommParts_needs, hudCommParts_wave } from './hudCommParts';
import { hudCommPlace_draw, hudCommPlace_keep, hudCommPlace_listen, hudCommPlace_moves } from './hudCommPlace';
import type { HudCommSlotsBar } from './hudCommSlots';
import { hudCommSlots_of, hudCommSlots_text } from './hudCommSlots';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_FONT } from './hudDraw';
import type { HudView, HudViewComm } from './hudView';

/** The player's own receiver is broken: nobody else is heard. */
export function hudComm_deaf(list: readonly HudViewComm[]): boolean {
  return list.some((entry) => entry.me && !entry.receiver);
}

const hudComm_heard = (entry: HudViewComm, deaf: boolean): boolean => entry.emitter && (entry.me || !deaf);

/** The bars of this frame, and everything their picture depends on, as text: with the time only while something in them moves. */
export function hudComm_bars(v: Pick<HudView, 'comm' | 'places'>, time: number): { bars: HudCommSlotsBar[]; key: string } {
  const { bars, moving } = hudCommSlots_of(v, time);
  let moves = moving;
  const deaf = hudComm_deaf(v.comm);
  hudCommPlace_keep(v.places.map((place) => place.id));
  for (const bar of bars) {
    if (hudCommPlace_listen(bar, time, hudCommSlots_text)) moves = true;
    const e = bar.entry;
    if (bar.place ? !deaf && hudCommPlace_moves(bar) : e && hudComm_heard(e, deaf) && (!!e.alarm || (e.npc ? e.text !== '' : e.level > hudCommParts_SILENT))) moves = true;
  }
  const key = [
    ...v.comm.map((e) => `${e.name},${e.color},${e.me},${e.npc},${e.emitter},${e.receiver},${e.alarm ?? ''},${(e.needs ?? []).map((n) => `${n.text}${n.have}`)}`),
    ...v.places.map((p) => `${p.id},${p.title},${p.second},${p.secondColor},${p.members},${p.aliens.map((a) => `${a.id}${a.color}`)},${p.captain}`),
  ].join('|');
  return { bars, key: `${moves ? time : ''}|${key}` };
}

/** How far right the bars reach. */
export function hudComm_width(bars: readonly HudCommSlotsBar[]): number {
  const c = hudDraw_CONFIG.comm;
  return Math.max(hudDraw_CONFIG.layout.margin + c.width, ...bars.map((bar) => bar.x + bar.w)) + c.gap;
}

/** How far the waves and beats of members in alarm reach around the bars. */
export function hudComm_overhang(list: readonly HudViewComm[]): number {
  const a = hudDraw_CONFIG.alarm;
  return list.some((e) => e.alarm) ? a.commRadius + a.waveLine : 0;
}

/** One member's bar and label, and where they go. */
interface HudCommGroup {
  entry: HudViewComm;
  x: number;
  width: number;
  /** The wave part: heard, or a stump that says ERROR. */
  heard: boolean;
  barTop: number;
  labelTop: number;
  labelHeight: number;
}

export function hudComm_draw(f: HudDrawFrame, bars: readonly HudCommSlotsBar[], top: number, deaf: boolean): void {
  const c = hudDraw_CONFIG.comm;
  const groups = bars.flatMap((bar): HudCommGroup[] => {
    const { entry } = bar;
    if (!entry) return [];
    const heard = hudComm_heard(entry, deaf);
    // A broken one is shorter, its bottom in the same place.
    const barTop = heard ? top : top + c.wave - hudCommParts_broken();
    return [{ entry, x: bar.x, width: bar.w, heard, barTop, labelTop: top + c.wave + c.labelGap, labelHeight: bar.h }];
  });
  // Shared bars over the ones they swallow; those in alarm last: they swell and send waves over the others.
  const hudComm_alarmed = (group: HudCommGroup) => group.heard && !!group.entry.alarm;
  for (const group of groups) if (!hudComm_alarmed(group)) hudComm_group(f, group, top);
  for (const bar of bars) if (bar.place) hudCommPlace_draw(f, bar, top, !deaf);
  for (const group of groups) if (hudComm_alarmed(group)) hudComm_beating(f, group, top);
}

/** A member in alarm: bar and label swell together on each beat; hurt, a wave leaves their outline (not the player's own: the health bar's is theirs). */
function hudComm_beating(f: HudDrawFrame, group: HudCommGroup, top: number): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  const a = hudDraw_CONFIG.alarm;
  const { entry, x, width, barTop } = group;
  const height = group.labelTop + group.labelHeight - barTop;
  if (entry.alarm === 'hurt' && !entry.me) {
    hudAlarm_waves(f, a.commRadius, (out) => {
      g.beginPath();
      g.roundRect(x - out, barTop - out, width + out * 2, height + out * 2, c.radius + out);
    });
  }
  const swell = a.commSwell * hudAlarm_swell(f.beats);
  g.save();
  // Wider by the share, taller by as many pixels: a long bar would jump otherwise.
  g.translate(x + width / 2, barTop + height / 2);
  g.scale(1 + swell, 1 + (swell * width) / height);
  g.translate(-x - width / 2, -barTop - height / 2);
  hudComm_group(f, group, top);
  g.restore();
}

function hudComm_group(f: HudDrawFrame, { entry, x, width, heard, barTop, labelTop, labelHeight }: HudCommGroup, top: number): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  const colors = hudDraw_CONFIG.colors;
  const hurt = heard && entry.alarm === 'hurt';
  const color = !heard ? colors.emergency : hurt ? colors.ink : entry.color;
  g.fillStyle = hurt ? colors.emergency : colors.ink;
  hudCommParts_box(g, x, barTop, width, top + c.wave - barTop, true);
  g.fill();
  hudCommParts_box(g, x, labelTop, width, labelHeight, false);
  g.fill();
  // The name, reading upward, its end at the top of its box (which may still be growing).
  g.save();
  g.clip();
  g.translate(x + width / 2, labelTop + c.labelPad);
  g.rotate(-Math.PI / 2);
  g.fillStyle = color;
  g.font = `700 ${c.font}px ${hudDraw_FONT}`;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(entry.name, 0, 1);
  g.restore();
  if (!heard) return hudCommParts_error(g, x + width / 2, top + c.wave);
  g.save();
  hudCommParts_box(g, x, top, width, c.wave, true);
  g.clip();
  if (entry.npc) hudComm_ticker(f, entry, x + width / 2, top, color);
  else hudCommParts_wave(f, entry, x + width / 2, top, color);
  g.restore();
}

/** What a robot needs, then what the NPC said, rotated, rolling like a news ticker and gone at the gap after the needs. */
function hudComm_ticker(f: HudDrawFrame, entry: HudViewComm, mid: number, top: number, color: string): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  g.save();
  g.translate(mid, top + c.wave);
  g.rotate(-Math.PI / 2);
  const from = hudCommParts_needs(g, [{ color, needs: entry.needs }], c.wave);
  if (entry.text) {
    const text = `${entry.text}   ·   `;
    g.font = `400 ${c.font}px ${hudDraw_FONT}`;
    const width = g.measureText(text).width;
    const shift = (f.time * c.tickerSpeed) % width;
    hudCommParts_after(g, from, c.wave);
    g.fillStyle = color;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (let at = from - shift; at < c.wave; at += width) g.fillText(text, at, 1);
  }
  g.restore();
}
