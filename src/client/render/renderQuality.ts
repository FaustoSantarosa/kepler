// @file Graphics quality: high (everything on), low (every optional effect off), auto (gives effects up one by one until frames reach 50 fps, back when there is room) or toaster (for very slow computers: whatever is only there to look good is gone).
//
// The one owner of what is on: each effect asks renderQuality_on every frame, the renderer asks for its pixel ratio.
// Looks only, per browser: never read into the game. Never given up (the user's rule): sun shadows (only their map gets
// coarser), all grass, insects, rain and snow (far rain and snow may be faked: 'richFall'); nor what the player must see (clouds, storms, the sea, lamps, markers).
// Toaster, which only the player chooses (auto never goes there), breaks that rule for shadows and part of the grass, but
// takes nothing away from the game: every rock, alien, plant and item is drawn, and is where the others see it.
import type * as THREE from 'three';

export type RenderQualityMode = 'high' | 'low' | 'auto' | 'toaster';
/** Optional effects: sun glare; the chest lamp's bounce light; every raining cloud's drops (off: near clouds only, far ones as curtains, renderWeatherFall); atmospheres' inner layer; their swirls (off: even air); the 2048² sun shadow map (off: 1024²); chest lamps' shadows; the ground's and caves' little hexagons (off: smooth, renderRelief); the full sea shader (off: renderLiquidPlain); things in front of the astronaut turning see-through (off: not drawn at all, renderPopOut). */
export type RenderQualityEffect = 'glare' | 'bounce' | 'richFall' | 'innerAir' | 'airSwirls' | 'fineShadows' | 'lampShadows' | 'relief' | 'richSea' | 'seeThrough' | RenderQualityBasic;
/** Given up by toaster alone: shadow maps (off: a dark spot under things, renderSpotShadow); shapes with all their triangles (off: renderPlainShape, simple grass, rounder clouds); every tuft of grass (off: about half, some on each grassy cell); planets and moons as they are in the sky seen from the ground (off: plain balls); star trails in a warp. */
type RenderQualityBasic = 'shadowMaps' | 'fullShapes' | 'allTufts' | 'skyBodies' | 'starTrails';

/** What auto gives up, in order, least missed first. A number = the resolution scale from there on. Costs: dev/docs/PERFORMANCE.md. */
const STEPS: readonly (RenderQualityEffect | number)[] = ['glare', 'bounce', 'richFall', 'innerAir', 'airSwirls', 'seeThrough', 'fineShadows', 0.85, 'lampShadows', 0.7, 'relief', 'richSea', 0.55];
const BASIC: ReadonlySet<string> = new Set<RenderQualityBasic>(['shadowMaps', 'fullShapes', 'allTufts', 'skyBodies', 'starTrails']);
/** Toaster's resolution scale, and the most device pixels per CSS pixel it starts from. */
const TOASTER = { scale: 0.5, ratio: 1 };
/** Auto's aim: under it for SLOW_WINDOWS windows in a row gives one thing up; at ROOM_FPS or more for ROOM_SECONDS takes one back. */
const TARGET_FPS = 50;
const ROOM_FPS = 55;
const SLOW_WINDOWS = 2;
const ROOM_SECONDS = 10;
/** A thing taken back that made frames slow again within this many seconds is not tried again for RETRY_SECONDS (doubling each time). */
const REGRET_SECONDS = 20;
const RETRY_SECONDS = 120;
/** Frames are judged in windows this long, their longest frame left out (one hitch is not slowness). */
const WINDOW_MS = 1000;
/** A gap this long is a hidden tab or a pause, not a slow frame. */
const GAP_MS = 500;

/** Device pixels per CSS pixel from which a screen is dense enough to go without antialiasing. */
const DENSE_SCREEN = 1.5;

let mode: RenderQualityMode = 'high';
let antialias = true;
let onSmoothing: (smooth: boolean) => void = () => {};
/** How many of STEPS are given up now. */
let step = 0;
/** What the renderer's pixel ratio was last set for (NaN = not yet). */
let drawnScale = NaN;
let last = 0;
let frames = 0;
let sum = 0;
let longest = 0;
let settling = true;
let slowWindows = 0;
let roomSeconds = 0;
let sinceBack = Infinity;
let waitSeconds = 0;
let nextWait = RETRY_SECONDS;

/**
 * Sets the mode, at once but for antialiasing: a canvas has it or not from its creation, so `smooth` (auto only: false
 * if this computer was too slow last time) counts before renderWorld_create. `remember`: auto found that out now.
 */
export function renderQuality_set(next: RenderQualityMode, smooth = true, remember: (smooth: boolean) => void = () => {}): void {
  mode = next;
  antialias = next === 'high' || (next === 'auto' && smooth);
  onSmoothing = remember;
  step = next === 'low' || next === 'toaster' ? STEPS.length : 0;
  slowWindows = roomSeconds = waitSeconds = 0;
  sinceBack = Infinity;
  nextWait = RETRY_SECONDS;
  renderQuality_restart();
}

export function renderQuality_mode(): RenderQualityMode {
  return mode;
}

/** For the canvas's creation. Never on a dense screen: there it made the browser miss frames in bursts, and jagged edges are too small to matter (decision 0053). */
export function renderQuality_antialias(): boolean {
  return antialias && window.devicePixelRatio < DENSE_SCREEN;
}

/** Is this effect on now? */
export function renderQuality_on(effect: RenderQualityEffect): boolean {
  if (BASIC.has(effect)) return mode !== 'toaster';
  const at = STEPS.indexOf(effect);
  return at < 0 || at >= step;
}

/** The resolution scale now (1 = full). */
export function renderQuality_scale(): number {
  if (mode === 'toaster') return TOASTER.scale;
  for (let i = step - 1; i >= 0; i--) {
    const given = STEPS[i];
    if (typeof given === 'number') return given;
  }
  return 1;
}

/** For the fps readout: the mode and how much is given up ("auto 3/8"). */
export function renderQuality_label(): string {
  return mode === 'auto' ? `auto ${step}/${STEPS.length}` : mode;
}

/** Each frame, before drawing: auto judges the last frames; the renderer gets the pixel ratio (the device's, at most 2, times the scale). */
export function renderQuality_frame(renderer: THREE.WebGLRenderer): void {
  if (mode === 'auto') renderQuality_judge(performance.now());
  const scale = renderQuality_scale();
  if (scale === drawnScale) return;
  drawnScale = scale;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mode === 'toaster' ? TOASTER.ratio : 2) * scale);
}

function renderQuality_judge(now: number): void {
  const frame = now - last;
  last = now;
  if (frame > GAP_MS) return renderQuality_restart();
  frames++;
  sum += frame;
  longest = Math.max(longest, frame);
  if (sum < WINDOW_MS || frames < 3) return;
  const fps = ((frames - 1) * 1000) / (sum - longest);
  const seconds = sum / 1000;
  const counts = !settling;
  renderQuality_restart(false);
  if (!counts) return; // just changed or just started: shaders compile
  sinceBack += seconds;
  waitSeconds = Math.max(0, waitSeconds - seconds);
  // A 50 Hz screen shows 50 at best, a hair less as measured: not slow.
  slowWindows = fps < TARGET_FPS - 1 ? slowWindows + 1 : 0;
  roomSeconds = fps >= ROOM_FPS ? roomSeconds + seconds : 0;
  if (slowWindows >= SLOW_WINDOWS) renderQuality_giveUp();
  else if (roomSeconds >= ROOM_SECONDS && waitSeconds <= 0) renderQuality_takeBack();
}

function renderQuality_giveUp(): void {
  slowWindows = 0;
  if (step >= STEPS.length) {
    // Nothing left but antialiasing, which takes a new canvas: from the next visit.
    if (antialias) onSmoothing(false);
    return;
  }
  if (sinceBack < REGRET_SECONDS) {
    waitSeconds = nextWait;
    nextWait *= 2;
  }
  step++;
  sinceBack = Infinity;
  renderQuality_restart();
}

function renderQuality_takeBack(): void {
  roomSeconds = 0;
  if (step === 0) {
    if (!antialias) onSmoothing(true); // all on with room to spare: try it again from the next visit
    return;
  }
  step--;
  sinceBack = 0;
  renderQuality_restart();
}

/** Starts a new window; `settle`: the next one does not count. */
function renderQuality_restart(settle = true): void {
  frames = sum = longest = 0;
  settling = settle;
  if (settle) roomSeconds = 0;
}
