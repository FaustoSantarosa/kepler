// @file The ?log file: every flight recorded since the last download, kept by the browser between page loads and downloaded as one JSON (F8).
import { renderLog_card } from '../render/renderLog';
import { appLogRow_FRAME, appLogRow_SECOND } from './appLogRow';
import { appSave_downloadText } from './appSave';
import { localMemory_getLog, localMemory_setLog } from './localMemory';
import { urlFlags_logQuery } from './urlFlags';

export interface AppLogFileFrames {
  /** Seconds into the flight. */
  t: number;
  place: string;
  /** One line per frame (appLogRow_FRAME), oldest first. */
  frames: number[][];
}

export interface AppLogFileFlight {
  seed: number;
  /** The page's flags (never the crew's link). */
  flags: string;
  version: string;
  date: string;
  host: boolean;
  /** performance.now() at its first frame; only for this page. */
  from: number;
  computer: { browser: string; card: string; cores: number; window: string; ratio: number };
  /** The screen's normal time between frames (ms), all frames counted, and those missed. */
  beat: number;
  frames: number;
  missed: number;
  seconds: number[][];
  misses: (AppLogFileFrames & { tick: number })[];
  marks: AppLogFileFrames[];
  /** [seconds, kind, text] */
  notes: [number, string, string][];
}

let flights: AppLogFileFlight[] = [];
/** Flights already in a downloaded file: still in the next one from this page, but not kept for the next page. */
let downloaded = 0;
/** How many seconds the last of them had then: played on after it, it is kept again. */
let downloadedSeconds = 0;

/** The flights earlier pages left. */
export function appLogFile_open(): void {
  try {
    const kept: unknown = JSON.parse(localMemory_getLog() || '[]');
    if (Array.isArray(kept)) flights = kept as AppLogFileFlight[];
  } catch {
    flights = [];
  }
}

export function appLogFile_flight(seed: number, from: number, host: boolean): AppLogFileFlight {
  const flight: AppLogFileFlight = {
    seed, flags: urlFlags_logQuery(), version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?', date: new Date().toISOString(), host, from,
    computer: { browser: navigator.userAgent, card: renderLog_card(), cores: navigator.hardwareConcurrency, window: `${innerWidth}x${innerHeight}`, ratio: devicePixelRatio },
    beat: 0, frames: 0, missed: 0, seconds: [], misses: [], marks: [], notes: [],
  };
  flights.push(flight);
  return flight;
}

/** Before the page goes: what no file has yet stays in the browser, the oldest flights dropped if they do not fit. */
export function appLogFile_keep(): void {
  const playedOn = downloaded > 0 && flights[downloaded - 1].seconds.length > downloadedSeconds + 5;
  let keep = flights.slice(playedOn ? downloaded - 1 : downloaded).filter((flight) => flight.seconds.length > 0);
  while (!localMemory_setLog(keep.length ? JSON.stringify(keep) : '') && keep.length > 0) keep = keep.slice(1);
}

/** False when there is nothing to download. */
export function appLogFile_download(): boolean {
  const full = flights.filter((flight) => flight.seconds.length > 0);
  if (full.length === 0) return false;
  const stamp = new Date().toISOString().slice(0, 19).replace(/[^\d]/g, '');
  appSave_downloadText(`kepler-log-${stamp}.json`, JSON.stringify({ kepler: 'log', format: 1, second: appLogRow_SECOND, frame: appLogRow_FRAME, flights: full }));
  downloaded = flights.length;
  downloadedSeconds = flights[downloaded - 1].seconds.length;
  return true;
}
