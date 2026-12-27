// @file This player taking damage, on the music (decision 0121): one deep dramatic note on the next hit of the score's grid, and what is seen of the wound (camera thrown, red flash of HUD and body, red contour of whoever did it) at the moment that note is heard. With no sound, at once.
import { config_CAMERA_HIT } from '../../shared/config';
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { lifeSound_CONFIG, lifeSound_hurt } from '../game/lifeSound';
import { musicGrid_next, musicGrid_notes, musicGrid_time } from '../game/musicGrid';
import { renderCameraHit_start } from '../render/renderCameraHit';
import { renderContour_strike } from '../render/renderContour';
import { hudScreen_flash } from '../ui/hudScreen';
import { appActions_note } from './appActions';
import { appMusic_clock, appMusic_volumes } from './appMusic';
import { appSound_heard, appSound_now, appSound_play, appSound_prepare } from './appSound';

/** Wounds whose note is not heard yet: its time (audio clock). */
let waiting: { when: number; event: PeerProtocolEvent }[] = [];
/** The last note: wounds on the same hit share it, unless a later one is worse. */
let last = { when: -1, points: 0 };
/** Two times closer than this (seconds) are the same hit: the grid slides a little with the tempo. */
const SAME = 0.05;
/** Seconds: a wound older than this is from a flight that ended, and is dropped. */
const OLD = 1;
/** The key whose recordings were asked for. */
let ready = -1;

/** A `damage` event on this player. */
export function appHurt_note(event: PeerProtocolEvent): void {
  const now = appSound_now();
  const clock = appHurt_heard() ? appMusic_clock(lifeSound_CONFIG.grid.eighthAboveBpm) : null;
  if (now === null || !clock) return appHurt_show(event);
  const { grid, score, origin } = clock;
  const from = musicGrid_next(grid, (now - origin) * 1000, lifeSound_CONFIG.grid.lateMs);
  const when = origin + musicGrid_time(grid, from) / 1000;
  waiting.push({ when, event });
  if (Math.abs(when - last.when) < SAME && event.b <= last.points) return;
  last = { when, points: event.b };
  for (const note of musicGrid_notes(score, grid, lifeSound_hurt(score, event.b), from, 100)) appSound_play(note, origin + note.at / 1000);
}

/** Each frame: shows the wounds whose note is heard now. */
export function appHurt_frame(): void {
  appHurt_prepare();
  if (waiting.length === 0) return;
  const heard = appSound_heard();
  // The camera winds up first: its throw is what falls on the note.
  const due = waiting.filter(({ when }) => heard === null || heard >= when - config_CAMERA_HIT.windSeconds);
  waiting = waiting.filter((one) => !due.includes(one));
  for (const { when, event } of due) if (heard === null || heard - when < OLD) appHurt_show(event);
}

/** Whether there is music or a note to be on time with. */
function appHurt_heard(): boolean {
  const { radio, outside } = appMusic_volumes();
  return radio > 0 || outside > 0;
}

/** With the radio off nothing loads the instruments: the first wound would be silent. */
function appHurt_prepare(): void {
  if (appSound_now() === null || appMusic_volumes().outside === 0) return;
  const clock = appMusic_clock(0);
  if (!clock || clock.score.key === ready) return;
  ready = clock.score.key;
  appSound_prepare(musicGrid_notes(clock.score, clock.grid, lifeSound_hurt(clock.score, lifeSound_CONFIG.hurt.crashPoints), 0, 100));
}

function appHurt_show(event: PeerProtocolEvent): void {
  appActions_note(event); // the body turns red
  renderCameraHit_start(event.b);
  hudScreen_flash();
  if (event.c && event.c !== event.a) renderContour_strike(event.c);
}
