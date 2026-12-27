// @file The heartbeat everything in alarm shares (HUD, sounds): its own rhythm, or the music's own heartbeat while that is heard (the score's scene for a hurt crew).
import { lifeSound_CONFIG } from '../game/lifeSound';
import { hudDraw_CONFIG } from '../ui/hudDraw';
import { appFlight_state } from './appFlight';
import { appMusic_clock, appMusic_volumes } from './appMusic';
import { appSound_heard } from './appSound';

/** Steps of the score from one heartbeat to the next (scenes.hurt.rules.drums.beat: two thumps, twice a bar). */
const STEPS = 4;
/** How fast it falls in with the music (per second). */
const LEAN = 5;

let beats = 0;

/** Heartbeats since the page opened: whole numbers are beats. */
export function appBeat_now(): number {
  return beats;
}

/** Each frame. */
export function appBeat_frame(dt: number): void {
  const music = appBeat_music();
  if (!music) {
    beats += dt / hudDraw_CONFIG.alarm.beatSeconds;
    return;
  }
  beats += dt / music.seconds;
  const off = music.at - beats;
  beats += (off - Math.round(off)) * Math.min(1, dt * LEAN);
}

/** Where the music's heartbeat is (in beats) and how long one lasts; null while it is not heard. */
export function appBeat_music(): { at: number; seconds: number } | null {
  const heard = appSound_heard();
  const clock = heard !== null && appMusic_volumes().radio > 0 ? appMusic_clock(lifeSound_CONFIG.grid.eighthAboveBpm) : null;
  if (heard === null || clock?.score.scene !== 'hurt' || !appFlight_state()?.music?.start) return null; // before the crew is out it is silent
  const { grid, score, origin } = clock;
  // score.step - 1 = the step at grid.at (musicGrid_bar).
  return { at: (score.step - 1 + ((heard - origin) * 1000 - grid.at) / grid.stepMs) / STEPS, seconds: (grid.stepMs * STEPS) / 1000 };
}
