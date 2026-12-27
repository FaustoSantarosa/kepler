// @file Loading a run behind the loading screen: every body, every CB's biota and every shader made ready, so nothing stops the picture later.
//
// Starts by itself when a flight's state appears (solo, host, or a guest's first keyframe) for a run not loaded yet. The
// host's game waits meanwhile (appFlight_hold). In small steps, so the bar keeps moving. A tab in the background gets
// no animation frames: the steps then go on by timer.
import type { GameState } from '../game/gameState';
import { renderPlanet_caves } from '../render/renderPlanet';
import { renderWarm_compile, renderWarm_draw, renderWarm_setPlacing } from '../render/renderWarm';
import { loadingScreen_fade, loadingScreen_hide, loadingScreen_isFull, loadingScreen_show } from '../ui/loadingScreen';
import { appBodies_buildNext, appBodies_caveScene, appBodies_crewAboard, appBodies_count, appBodies_run } from './appBodies';
import { appBoarding_arrive, appBoarding_cancel } from './appBoarding';
import { appFlight_hold, appFlight_isHost, appFlight_isRunning, appFlight_state } from './appFlight';
import { appHudView_prepare } from './appHudView';
import { appIntro_arrive } from './appIntro';
import { appPast_progress } from './appPast';
import { appView_designs, appView_frame, appView_setScene } from './appView';

/** The run loaded or loading (appBodies_run); '' = none. */
let run = '';
let loading = false;
/** Share of the bar that making the past takes, and about how long a guest waits for it (ms). */
const PAST = 0.6;
const GUEST_MS = 20_000;
/** When this browser began to wait for a flight's state (0: it does not), and the share of the bar done by then. */
let since = 0;
let before = 0;
/** Most astronauts whose lamps light one place: each number of lit lamps needs its own programs. */
const MOST_LAMPS = 4;
/** Share of the bar each part takes (about its share of the time). */
const PART = { build: 0.3, compile: 0.5, draw: 0.2 };
/** A step waits for the next frame, or this long when the tab gets none (ms). */
const NO_FRAME_MS = 200;
/** Most frames to wait for the bar to look full at the end. */
const FULL_FRAMES = 60;

/** Each frame: starts loading when a new run appears. True while loading: nothing else is drawn then. */
export function appLoading_frame(): boolean {
  const state = appFlight_state();
  if (!state && appFlight_isRunning()) {
    // Its past is being made: here, or at the host's, who does not say how far it is.
    since ||= performance.now();
    loadingScreen_show(PAST * (appFlight_isHost() ? appPast_progress() : 1 - Math.exp((since - performance.now()) / GUEST_MS)));
    return true;
  }
  if (since) {
    since = 0;
    if (state) before = PAST;
    else loadingScreen_hide();
  }
  const now = state ? appBodies_run(state) : '';
  if (now !== run) {
    run = now;
    if (state) void appLoading_load(state, now);
    else {
      appBoarding_cancel(false); // stopped behind the black
      appLoading_end();
    }
  }
  return loading;
}

async function appLoading_load(state: GameState, mine: string): Promise<void> {
  loading = true;
  appFlight_hold(true);
  loadingScreen_show(0);
  try {
    await appLoading_steps(state, () => run !== mine);
    if (run !== mine) return;
    if (appIntro_arrive(state, appBoarding_arrive())) await loadingScreen_fade(); // black behind it: it fades into that, and the game waits
  } finally {
    if (run === mine) appLoading_end(); // else another run took over, or the flight ended
  }
}

async function appLoading_steps(state: GameState, stopped: () => boolean): Promise<void> {
  let done = 0;
  const from = before; // where the past left the bar
  before = 0;
  const appLoading_part = (size: number) => (share: number): void => loadingScreen_show(from + (1 - from) * (done + size * share));
  await appLoading_pause(); // the screen itself first
  await appLoading_pause();
  if (stopped()) return;

  const build = appLoading_part(PART.build);
  const steps: (() => void)[] = [() => appView_designs(state), () => appView_setScene(state)];
  for (let i = appBodies_count(state); i > 0; i--) steps.push(() => appBodies_buildNext(state));
  steps.push(() => appBodies_crewAboard(state), ...appHudView_prepare(state), () => { // far caves are built on approach: these are here for their programs
    const caves = appBodies_caveScene(state);
    if (caves) renderPlanet_caves(caves);
  }, appLoading_place, appLoading_place);
  for (let i = 0; i < steps.length; i++) {
    steps[i]();
    build((i + 1) / steps.length);
    await appLoading_pause();
    if (stopped()) return;
  }
  done += PART.build;

  // No lamp lit (day), then one astronaut's, up to the whole crew's.
  const lamps = Math.min(MOST_LAMPS, Math.max(1, state.players.size)) + 1;
  for (let lit = 0; lit < lamps; lit++) {
    await renderWarm_compile(lit, appLoading_pause, appLoading_part(PART.compile / lamps));
    if (stopped()) return;
    done += PART.compile / lamps;
  }
  for (let lit = 0; lit < lamps; lit++) {
    await renderWarm_draw(lit, appLoading_pause, appLoading_part(PART.draw / lamps));
    if (stopped()) return;
    done += PART.draw / lamps;
  }
  appView_frame(1 / 60); // the real first frames, still covered
  await appLoading_pause();
  if (stopped()) return;
  appView_frame(1 / 60);
  loadingScreen_show(1);
  for (let i = 0; i < FULL_FRAMES && !loadingScreen_isFull() && !document.hidden && !stopped(); i++) await appLoading_pause();
}

/** Everything put in its place without drawing: the things, lamps, sky and particles exist, so they are made ready too. */
function appLoading_place(): void {
  renderWarm_setPlacing(true);
  try {
    appView_frame(1 / 60);
  } finally {
    renderWarm_setPlacing(false);
  }
}

function appLoading_end(): void {
  loading = false;
  appFlight_hold(false);
  loadingScreen_hide();
}

function appLoading_pause(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, NO_FRAME_MS);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
