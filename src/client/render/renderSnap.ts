// @file Lets a drawn animation fall on the music (view only): its clock runs a little faster or slower so that chosen moments of it land on hits of the score's grid. Without music it runs as always.
//
// To snap another animation: renderSnap_new with the moments that should hit, renderSnap_step each frame, and draw at
// `drawn`. The rules know nothing of it: an animation begins with its tick, never waits, and ends when they say.

/** The music as heard in this browser: now, and the hit of its grid (or the whole step, where the notes are) nearest to a time. Seconds. */
export interface RenderSnapMusic {
  now: number;
  nearest: (at: number) => number;
  nearestStep: (at: number) => number;
}

/** Seconds since an animation began: really, and as drawn. */
export interface RenderSnapWay {
  real: number;
  drawn: number;
  end: number;
  /** Its moments still to come that want a hit (drawn time), and the hit the first of them goes for (the music's time). */
  hits: number[];
  target: number | null;
}

/** A moment moves to a whole step no further away than this (seconds), else to the nearest hit (at most 0.14 away). */
const TO_STEP = 0.15;
/** Slowest and fastest an animation may look because of the music; a hit that needs more is left alone. */
const RATES = [0.7, 1.45];

/** Seconds between the score composing a step and its being heard (gameMusic_HEARD_TICKS), and the shortest and longest a move may last to meet it. */
const REACH = 0.2;
const REACHES = [0.08, 0.4];

let music: RenderSnapMusic | null = null;

/** Each frame, before drawing; null: no music is heard. */
export function renderSnap_setMusic(next: RenderSnapMusic | null): void {
  music = next;
}

/** An animation `end` seconds long, already `late` seconds in. */
export function renderSnap_new(end: number, hits: number[], late = 0): RenderSnapWay {
  return { real: late, drawn: late, end, hits: hits.filter((hit) => hit > late), target: null };
}

/** Each frame: moves it on; returns how many seconds of the animation passed. */
export function renderSnap_step(way: RenderSnapWay, dt: number): number {
  const goal = way.hits[0] ?? way.end;
  const todo = goal - way.drawn;
  way.target = music && way.hits.length > 0 ? renderSnap_target(way, music, goal, dt) : null;
  let passed = dt;
  if (way.target !== null || way.drawn !== way.real) {
    // No hit to go for: back to its usual times, by its next moment.
    const left = way.target !== null && music ? way.target - music.now + dt : goal - way.real;
    passed = dt * (left > 0 ? Math.max(RATES[0], Math.min(RATES[1], todo / left)) : todo > 0 ? RATES[1] : 1);
  }
  way.real += dt;
  way.drawn += passed;
  while (way.hits.length > 0 && way.drawn >= way.hits[0] - 1e-6) {
    way.hits.shift();
    way.target = null;
  }
  return passed;
}

/** Seconds until the hit it goes for; null: none. */
export function renderSnap_wait(way: RenderSnapWay): number | null {
  return music && way.target !== null ? way.target - music.now : null;
}

/** How long a robot's move lasts so that it arrives on the beat it began for (the rules begin it as the score composes the step, which is heard REACH later); without music, `usual`. */
export function renderSnap_reach(usual: number): number {
  if (!music) return usual;
  const left = music.nearestStep(music.now + REACH) - music.now;
  return left >= REACHES[0] && left <= REACHES[1] ? left : usual;
}

/** For what turns all the time: seconds of it to show for a frame's `dt`: a push that ends on each step, then rest. Without music, `dt`. */
export function renderSnap_beat(dt: number): number {
  if (!music) return dt;
  const t = 1 + (music.now - music.nearestStep(music.now)) / REACH;
  return t > 0 && t < 1 ? dt * 4 * Math.sin(Math.PI * t) ** 2 : 0;
}

/** The hit it goes for: chosen once, near the moment's usual time, then followed as the tempo changes. */
function renderSnap_target(way: RenderSnapWay, heard: RenderSnapMusic, goal: number, dt: number): number | null {
  if (way.target !== null) return heard.nearest(way.target);
  const usual = heard.now + goal - (way.real + dt);
  const step = heard.nearestStep(usual);
  const hit = Math.abs(step - usual) <= TO_STEP ? step : heard.nearest(usual);
  const left = hit - heard.now + dt;
  return left > 0 && (goal - way.drawn) / left >= RATES[0] && (goal - way.drawn) / left <= RATES[1] ? hit : null;
}
