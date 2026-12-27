// @file The black sheet that hides the waiting room while another seed's ships, robot and stars take the place of the old ones: slides in from the top, very fast, and out to the top again. Over the picture and its name tags, under the dialogs.
import config from './renderWaitingRoom.config.json';

/** A slow frame (the new ship being built) must not eat the slide out. */
const LONGEST_FRAME = 1 / 30;
let sheet: HTMLElement | null = null;
/** 0 = out of the picture, 1 = covers it. */
let share = 0;

/** Out of the picture at once. */
export function renderWaitingRoomWipe_clear(): void {
  sheet?.remove();
  sheet = null;
  share = 0;
}

/** Whether the last frame shown was all black: the moment to swap. */
export function renderWaitingRoomWipe_covers(): boolean {
  return share >= 1;
}

/** Each frame: in while something waits to be swapped (`wanted`), else out. */
export function renderWaitingRoomWipe_update(parent: HTMLElement | null, wanted: boolean, dt: number): void {
  if (!wanted && share === 0) return;
  const step = Math.min(dt, LONGEST_FRAME) / Math.max(0.01, config.swap.seconds);
  share = Math.max(0, Math.min(1, share + (wanted ? step : -step)));
  if (share === 0) return renderWaitingRoomWipe_clear();
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.className = 'wipe'; // app/style.css
    parent?.append(sheet);
  }
  sheet.style.transform = `translateY(${(share - 1) * 100}%)`;
}
