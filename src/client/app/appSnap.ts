// @file Hands the renderer the music as this browser hears it, so some animations fall on its hits (renderSnap); nothing while it is not heard.
import { lifeSound_CONFIG } from '../game/lifeSound';
import { musicGrid_nearest } from '../game/musicGrid';
import { renderSnap_setMusic } from '../render/renderSnap';
import { appMusic_clock, appMusic_volumes } from './appMusic';
import { appSound_heard } from './appSound';

/** The audio clock moves in small jumps: ours moves with the frames and leans toward it. */
const LEAN = 0.1;
const JUMP = 0.1;
let now = 0;

/** Each frame, before drawing. */
export function appSnap_frame(dt: number): void {
  const heard = appSound_heard();
  const clock = heard !== null && appMusic_volumes().radio > 0 ? appMusic_clock(lifeSound_CONFIG.grid.eighthAboveBpm) : null;
  if (heard === null || !clock) return renderSnap_setMusic(null);
  now += dt;
  now += Math.abs(heard - now) > JUMP ? heard - now : (heard - now) * LEAN;
  const { grid, origin } = clock;
  const appSnap_nearest = (every: 1 | 2) => (at: number): number => origin + musicGrid_nearest({ ...grid, every }, (at - origin) * 1000) / 1000;
  renderSnap_setMusic({ now, nearest: appSnap_nearest(grid.every), nearestStep: appSnap_nearest(2) });
}
