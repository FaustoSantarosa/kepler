// @file The ?log test flag: records how the game runs while you play (each second, each missed frame with what led to it, what happened) for appLogFile to download. F9 marks "it felt wrong here".
//
// Read by dev/perf/readLog.mjs. Without the flag every function here does nothing. No names, crew links or voices go in.
import { appCrash_onReport } from './appCrash';
import { appFlight_isHost, appFlight_myId, appFlight_state } from './appFlight';
import { appLogFile_download, appLogFile_flight, appLogFile_keep, appLogFile_open } from './appLogFile';
import type { AppLogFileFlight } from './appLogFile';
import { appLogTimes_take } from './appLogTimes';
import { appLogRow_of, appLogRow_place } from './appLogRow';
import { renderLog_begin, renderLog_end, renderLog_start, renderLog_take } from '../render/renderLog';
import { renderQuality_label } from '../render/renderQuality';
import { hudScreen_takeWork } from '../ui/hudScreen';
import { logPanel_flash, logPanel_show } from '../ui/logPanel';
import { urlFlags_read } from './urlFlags';

/** Frames kept with a missed one: those before it and itself. */
const BEFORE = 8;
/** Frames kept with a mark (about 10 s at 60 Hz). */
const RECENT = 600;
/** Most missed frames written out per flight; the rest are only counted. */
const MOST_MISSES = 500;
/** A gap over this many normal frames is a missed one; over GAP_MS it is a hidden tab or a pause. */
const LATE = 1.5;
const GAP_MS = 1000;

let on = false;
let flight: AppLogFileFlight | null = null;
let last = 0;
/** The screen's normal time between frames (ms), learnt from the last second. */
let beat = 1000 / 60;
let recent: number[][] = [];
let gaps: number[] = [];
let second: { from: number; frames: number[]; list: number[][]; missed: number; gpu: number[] } = { from: 0, frames: [], list: [], missed: 0, gpu: [] };
let known = { place: '', quality: '', paused: false, over: false };

export function appLog_start(): void {
  if (!urlFlags_read().log) return;
  on = true;
  renderLog_start();
  appLogFile_open();
  logPanel_show({ onMark: appLog_mark, onDownload: appLog_download });
  window.addEventListener('keydown', (event) => {
    if (event.repeat || (event.code !== 'F8' && event.code !== 'F9')) return;
    event.preventDefault();
    if (event.code === 'F8') appLog_download();
    else appLog_mark();
  });
  window.addEventListener('pagehide', appLogFile_keep); // a new seed in the address loads the page again: nothing is lost
  document.addEventListener('visibilitychange', () => {
    appLog_note(document.hidden ? 'hidden' : 'visible');
    if (document.hidden) appLogFile_keep();
  });
  window.addEventListener('resize', () => appLog_note('resize', `${innerWidth}x${innerHeight} at ${devicePixelRatio}`));
  appCrash_onReport((report) => appLog_note('crash', report));
  appLog_watchLong();
}

/** Draws the frame, with the graphics card's time for it now and then. */
export function appLog_draw(work: () => void): void {
  if (!on) return work();
  renderLog_begin();
  work();
  renderLog_end();
}

/** Something that happened, with its time in the flight. */
export function appLog_note(kind: string, text = ''): void {
  if (on) flight?.notes.push([appLog_time(performance.now()), kind, text]);
}

/** Each frame, last: `time` is the frame's own, `loading` while the loading screen covers everything. */
export function appLog_frame(time: number, loading: boolean): void {
  if (!on) return;
  const gap = time - last;
  last = time;
  const spent = appLogTimes_take();
  const hud = hudScreen_takeWork();
  const drawn = renderLog_take();
  const state = appFlight_state();
  if (!state || loading) {
    if (!state) flight = null;
    known.place = 'start'; // until the first second is over
    recent = [];
    return;
  }
  if (!flight || flight.seed !== state.header.seed) appLog_begin(time, state.header.seed);
  if (!flight) return;
  // What this frame did. Its gap is the wait before it: look for the cause in the frames above it.
  const row = [appLog_round(gap), appLog_round(spent.tick), appLog_round(spent.view), appLog_round(spent.hud), appLog_round(hud.ms), hud.painted, drawn.uploadKB, drawn.uploads, drawn.made, drawn.calls, drawn.moved, drawn.turned];
  if (recent.push(row) > RECENT) recent.shift();
  if (drawn.gpuMs !== null) second.gpu.push(drawn.gpuMs);
  if (gap > GAP_MS || document.hidden) return;
  second.frames.push(gap);
  second.list.push(row);
  if (gap > beat * LATE) {
    second.missed++;
    flight.missed++;
    if (flight.misses.length < MOST_MISSES) flight.misses.push({ t: appLog_time(time), tick: state.header.tick, place: known.place, frames: recent.slice(-BEFORE) });
  }
  if (time - second.from >= 1000) appLog_second(time);
}

function appLog_begin(time: number, seed: number): void {
  flight = appLogFile_flight(seed, time, appFlight_isHost());
  recent = [];
  known = { place: 'start', quality: '', paused: false, over: false };
  second = { from: time, frames: [], list: [], missed: 0, gpu: [] };
}

/** A second is over: its line, the changes since the last one, and the screen's normal time between frames. */
function appLog_second(time: number): void {
  const state = appFlight_state();
  if (!flight || !state) return;
  flight.seconds.push(appLogRow_of(state, appFlight_myId(), appLog_time(time), second));
  flight.frames += second.frames.length;
  gaps = [...gaps, ...second.frames].slice(-240);
  beat = Math.max(2, [...gaps].sort((a, b) => a - b)[gaps.length >> 1]);
  flight.beat = appLog_round(beat);
  second = { from: time, frames: [], list: [], missed: 0, gpu: [] };
  const now = { place: appLogRow_place(state, appFlight_myId()), quality: renderQuality_label(), paused: !!state.header.paused, over: !!state.header.gameOver };
  if (now.place !== known.place) appLog_note('place', now.place);
  if (now.quality !== known.quality) appLog_note('quality', now.quality);
  if (now.paused !== known.paused) appLog_note(now.paused ? 'paused' : 'resumed');
  if (now.over && !known.over) appLog_note('game over');
  known = now;
}

/** F9: the player felt something. Keeps the last seconds frame by frame. */
function appLog_mark(): void {
  if (!flight) return logPanel_flash('no flight yet');
  flight.marks.push({ t: appLog_time(performance.now()), place: known.place, frames: recent.slice() });
  logPanel_flash(`marked (${flight.marks.length})`);
}

function appLog_download(): void {
  logPanel_flash(appLogFile_download() ? 'downloaded' : 'nothing recorded yet');
}

/** Work that kept the page busy over 50 ms, with the function that did it when the browser says. */
function appLog_watchLong(): void {
  const kind = PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame') ? 'long-animation-frame' : 'longtask';
  if (!PerformanceObserver.supportedEntryTypes?.includes(kind)) return;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const scripts = (entry as PerformanceEntry & { scripts?: { duration: number; invoker: string; sourceFunctionName: string }[] }).scripts ?? [];
      if (flight) flight.notes.push([appLog_time(entry.startTime), 'long', `${Math.round(entry.duration)} ms ${scripts.map((s) => `${s.sourceFunctionName || s.invoker} ${Math.round(s.duration)}`).join(', ')}`.trim()]);
    }
  }).observe({ type: kind });
}

/** Seconds since the flight's first drawn frame. */
function appLog_time(time: number): number {
  return flight ? Math.round(time - flight.from) / 1000 : 0;
}

function appLog_round(value: number): number {
  return Math.round(value * 100) / 100;
}

