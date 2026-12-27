// @file Crash reports: any uncaught error shows (and logs) which seed, planet and tick it happened on, with a link to replay it.
import { crashPanel_show } from '../ui/crashPanel';
import { appFlight_isHost, appFlight_isRunning, appFlight_seed, appFlight_state } from './appFlight';
import { urlFlags_replayLink } from './urlFlags';

const STACK_LINES = 8;
/** The last crash shown: an error repeated every tick or frame is reported once. */
let shown = '';
let onReport: (report: string) => void = () => {};

/** Also hands every report on (the ?log recording). */
export function appCrash_onReport(listener: (report: string) => void): void {
  onReport = listener;
}

/** Starts listening. Call before anything else runs, so a crash while starting is reported too. */
export function appCrash_start(): void {
  // No error object: browser notices (ResizeObserver) and other sites' scripts (extensions), not the game.
  window.addEventListener('error', (event) => {
    if (event.error) appCrash_report(event.error);
  });
  // DOMException: the browser refused something (microphone, clipboard); the game goes on.
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason instanceof Error && !(event.reason instanceof DOMException)) appCrash_report(event.reason);
  });
}

function appCrash_report(error: unknown): void {
  const seed = appFlight_seed();
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const key = `${seed}/${message}`;
  if (key === shown) return;
  shown = key;
  const link = seed === null ? null : urlFlags_replayLink(seed);
  const report = [...appCrash_place(seed), ...(link ? [`replay: ${link}`] : []), message, ...appCrash_stack(error, message)].join('\n');
  console.error(`[kepler crash]\n${report}`);
  onReport(report);
  crashPanel_show(report, link);
}

/** Where the game was: version, seed, planet, tick, and what else changes a world. */
function appCrash_place(seed: number | null): string[] {
  const version = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?'}`;
  if (seed === null) return [`${version} · no flight yet`];
  const state = appFlight_state();
  if (!state) return [`${version} · seed ${seed} · ${appFlight_isRunning() ? 'no state' : 'while making the world'}`];
  const h = state.header;
  return [
    `${version} · seed ${seed} · body ${state.planet.bodyIndex} · tick ${h.tick}`,
    `${appFlight_isHost() ? 'host' : 'guest'} · players ${state.players.size} · difficulty ${h.difficulty} · ship ${h.shipMode === 1 ? 'flying' : 'landed'}`,
  ];
}

/** The top of the stack, without the message line some browsers repeat there. */
function appCrash_stack(error: unknown, message: string): string[] {
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  return stack.split('\n').filter((line) => line.trim() && line.trim() !== message).slice(0, STACK_LINES);
}
