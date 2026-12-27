// @file The HUD's alarms: the heartbeat everything in alarm shares (its swell and the waves that leave an outline on each beat), and the player's own health bar beating.
//
// Time is counted in heartbeats (HudDrawFrame.beats: whole numbers are beats), handed in by the app, which keeps them
// with the music's own heartbeat. Numbers: `alarm` in hudScreen.config.json (interface lab).
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG } from './hudDraw';

/** The second, softer thump of a heartbeat: when (share of a beat) and how strong. The music's heartbeat has it there too. */
const SECOND = { at: 0.25, strength: 0.6 };
/** How fast a thump comes (share of a beat) and dies away. */
const RISE = 0.04;
const FALL = 13;

/** 0 at rest … 1 at a beat's first thump. */
export function hudAlarm_swell(beats: number): number {
  const at = beats - Math.floor(beats);
  return Math.min(1, hudAlarm_thump(at) + SECOND.strength * hudAlarm_thump(at - SECOND.at));
}

function hudAlarm_thump(at: number): number {
  return at < 0 ? 0 : at < RISE ? at / RISE : Math.exp((RISE - at) * FALL);
}

/** What costs the player health flashes red: whether it is red now. */
export function hudAlarm_drain(time: number): boolean {
  const period = Math.max(0.05, hudDraw_CONFIG.alarm.drainSeconds);
  return (time / period) % 1 < 0.5;
}

/**
 * The waves under way, one per beat: `outline` draws the path of the shape grown by so many pixels, stroked in the
 * emergency color, fading as it spreads to `radius`.
 */
export function hudAlarm_waves(f: HudDrawFrame, radius: number, outline: (out: number) => void): void {
  const a = hudDraw_CONFIG.alarm;
  const g = f.g;
  g.save();
  g.strokeStyle = hudDraw_CONFIG.colors.emergency;
  for (let beat = Math.floor(f.beats); beat > f.beats - a.waveBeats; beat--) {
    const age = (f.beats - beat) / a.waveBeats;
    g.globalAlpha = a.waveOpacity * (1 - age) ** 2;
    g.lineWidth = a.waveLine * (1 - age * 0.6);
    outline(radius * (1 - (1 - age) ** 2)); // fast at first, slower as it fades
    g.stroke();
  }
  g.restore();
}

/** The strip the beating health bar and its waves need, up from the window's bottom. */
export function hudAlarm_healthBox(f: Pick<HudDrawFrame, 'w' | 'full'>): { x: number; y: number; w: number; h: number } {
  const a = hudDraw_CONFIG.alarm;
  const h = Math.min(f.full, hudDraw_CONFIG.band.healthHeight + a.healthSwell + a.healthRadius + a.waveLine);
  return { x: 0, y: f.full - h, w: f.w, h };
}

/** The player is hurt: the health left swells over the other bars on each beat and sends waves up the view. */
export function hudAlarm_health(f: HudDrawFrame, health: number): void {
  const a = hudDraw_CONFIG.alarm;
  const g = f.g;
  const width = f.w * Math.max(0, Math.min(1, health));
  const tall = hudDraw_CONFIG.band.healthHeight + a.healthSwell * hudAlarm_swell(f.beats);
  hudAlarm_waves(f, a.healthRadius, (out) => {
    const height = hudDraw_CONFIG.band.healthHeight + out;
    g.beginPath();
    g.roundRect(-out, f.full - height, width + out * 2, height * 2, Math.min(out, height)); // its lower half is under the window
  });
  g.fillStyle = hudDraw_CONFIG.colors.emergency;
  g.fillRect(0, f.full - tall, width, tall);
}
