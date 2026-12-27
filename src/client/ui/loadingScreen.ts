// @file The loading screen: black, lines flying past as in a warp (speedLines) that glitch twice about halfway (the space-time anomaly: everything jumps and the hexagon says ERROR), a white hexagon with a second one outside it that grows edge by edge as things load, the name at the bottom. Shows the share it is given; it can fade to black before it goes.
import type { SpeedLinesView } from './speedLines';
import { speedLines_CONFIG, speedLines_start } from './speedLines';

const TITLE = 'INNER WILDS';
/** Hexagon sizes (px): the base's middle line (center to corner), both lines' thickness, how far the two overlap. */
const RADIUS = 46;
const THICK = 4;
const OVERLAP = 0.6;
/** From a side's middle to the corner: 1 / cos 30°. */
const CORNER = 2 / Math.sqrt(3);
/** The bar covers this share of what is left each second (exponential), so it moves smoothly between steps. */
const FOLLOW = 9;
/** Seconds the whole screen takes to fade to black. */
const FADE_SECONDS = 1.2;

type LoadingScreenPoint = [number, number];

let box: HTMLDivElement | null = null;
let bar: SVGPathElement | null = null;
/** All that stands over the lines, and the word in the hexagon during a glitch. */
let front: HTMLElement | null = null;
let word: HTMLElement | null = null;
let lines: SpeedLinesView | null = null;
/** The black that covers it all as it fades. */
let veil: HTMLElement | null = null;
let target = 0;
let shown = 0;
let last = 0;
let frame = 0;

/** Shows the screen with `share` (0..1) loaded. The bar never goes back. */
export function loadingScreen_show(share: number): void {
  if (!box) loadingScreen_mount();
  veil?.remove(); // another run took over during the fade
  veil = null;
  target = Math.max(target, Math.min(1, share));
}

/** The bar has reached the end on screen. */
export function loadingScreen_isFull(): boolean {
  return shown >= 1;
}

/**
 * Fades to black, the lines still flying; it stays black until hidden. Done when the black is seen to be full (the first
 * frames after loading can stall for a second), or by a longer timer: a tab in the background gets no animation.
 */
export function loadingScreen_fade(): Promise<void> {
  if (!box) return Promise.resolve();
  veil = document.createElement('div');
  veil.className = 'loading-veil'; // placed in app/style.css
  box.append(veil);
  const fade = veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_SECONDS * 1000, easing: 'ease-in-out', fill: 'forwards' });
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, FADE_SECONDS * 3000);
    fade.onfinish = () => {
      clearTimeout(timer);
      resolve();
    };
  });
}

export function loadingScreen_hide(): void {
  cancelAnimationFrame(frame);
  lines?.stop();
  box?.remove();
  box = bar = front = word = lines = veil = null;
}

function loadingScreen_mount(): void {
  target = shown = 0;
  last = performance.now();
  const size = Math.ceil((RADIUS + THICK * 2) * CORNER) * 2;
  box = document.createElement('div');
  box.className = 'loading-screen'; // placed in app/style.css
  box.innerHTML = `<div><svg width="${size}" height="${size}" viewBox="${-size / 2} ${-size / 2} ${size} ${size}"><path/><path/></svg><b></b><p></p></div>`;
  const [base, outer] = box.querySelectorAll('path');
  const [inside, outside] = loadingScreen_ring(RADIUS);
  base.setAttribute('d', loadingScreen_path(outside) + loadingScreen_path(inside));
  bar = outer;
  (box.querySelector('p') as HTMLElement).textContent = TITLE;
  front = box.querySelector('div') as HTMLElement;
  front.style.transformOrigin = `50% ${speedLines_CONFIG.loading.centerY * 100}%`; // the lines' center
  word = box.querySelector('b') as HTMLElement;
  word.textContent = speedLines_CONFIG.glitch.word;
  lines = speedLines_start();
  box.prepend(lines.canvas);
  document.body.append(box);
  loadingScreen_frame(last);
}

function loadingScreen_frame(now: number): void {
  frame = requestAnimationFrame(loadingScreen_frame);
  const dt = Math.max(0, now - last) / 1000;
  last = now;
  const before = shown;
  shown += (target - shown) * (1 - Math.exp(-FOLLOW * dt));
  if (target - shown < 0.004) shown = target;
  for (const name of ['first', 'second'] as const) {
    const { at } = speedLines_CONFIG.glitch[name];
    if (before < at && shown >= at && front && word) lines?.glitch(name, front, word);
  }
  bar?.setAttribute('d', loadingScreen_bar(shown));
}

/** A hexagon line's inner and outer corners (a corner on top, clockwise), its middle line's corners at `radius`. */
function loadingScreen_ring(radius: number): [LoadingScreenPoint[], LoadingScreenPoint[]] {
  const loadingScreen_corners = (r: number): LoadingScreenPoint[] =>
    Array.from({ length: 6 }, (_, i) => [Math.sin((i * Math.PI) / 3) * r, -Math.cos((i * Math.PI) / 3) * r]);
  const half = (THICK / 2) * CORNER; // thickness is measured across the sides, corners reach farther
  return [loadingScreen_corners(radius - half), loadingScreen_corners(radius + half)];
}

/**
 * The outer hexagon drawn up to `share`, as one filled shape, so its corners are true miters and no seam shows: the
 * finished sides, then the side being drawn, cut square across where it ends.
 */
function loadingScreen_bar(share: number): string {
  if (share <= 0) return '';
  const [inner, outer] = loadingScreen_ring(RADIUS + (THICK - OVERLAP) * CORNER);
  if (share >= 1) return loadingScreen_path(outer) + loadingScreen_path(inner);
  const side = Math.floor(share * 6);
  const [from, to] = [outer[side], outer[(side + 1) % 6]];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const along: LoadingScreenPoint = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const inward: LoadingScreenPoint = [-along[1], along[0]];
  const end = (share * 6 - side) * length;
  // The miters: near a corner the cut meets the line between the outer and inner corner before the full thickness.
  const slope = Math.sqrt(3); // 60° between a side and the miter line
  const depth = Math.min(THICK, end * slope, (length - end) * slope);
  const loadingScreen_at = (s: number, d: number): LoadingScreenPoint => [from[0] + along[0] * s + inward[0] * d, from[1] + along[1] * s + inward[1] * d];
  const points = [...outer.slice(0, side + 1), loadingScreen_at(end, 0), loadingScreen_at(end, depth)];
  if ((length - end) * slope < THICK) points.push(inner[(side + 1) % 6]);
  points.push(...inner.slice(0, side + 1).reverse());
  return loadingScreen_path(points);
}

const loadingScreen_path = (points: readonly LoadingScreenPoint[]): string => `M${points.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join('L')}Z`;
