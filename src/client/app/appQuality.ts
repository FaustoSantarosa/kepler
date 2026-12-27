// @file Graphics quality for this player: the page's ?quality flag, else the saved choice, else auto; changed from the waiting room and the pause menu.
import type { RenderQualityMode } from '../render/renderQuality';
import { renderQuality_mode, renderQuality_set } from '../render/renderQuality';
import { localMemory_getQuality, localMemory_getSmooth, localMemory_setQuality, localMemory_setSmooth } from './localMemory';
import { urlFlags_read } from './urlFlags';

const MODES: readonly RenderQualityMode[] = ['auto', 'high', 'low', 'toaster'];

/** Before the renderer is created (antialiasing is decided then). */
export function appQuality_start(): void {
  const saved = MODES.find((mode) => mode === localMemory_getQuality());
  appQuality_apply(urlFlags_read().quality ?? saved ?? 'auto');
}

/** The pause menu's button: the next mode, kept for the next visits (a ?quality flag in the address still wins there). */
export function appQuality_next(): void {
  appQuality_choose(MODES[(MODES.indexOf(renderQuality_mode()) + 1) % MODES.length]);
}

/** The waiting room's list: this player's choice, kept too. */
export function appQuality_choose(next: RenderQualityMode): void {
  localMemory_setQuality(next);
  localMemory_setSmooth(true); // a new choice: auto finds out again whether antialiasing is too much
  appQuality_apply(next);
}

function appQuality_apply(mode: RenderQualityMode): void {
  renderQuality_set(mode, localMemory_getSmooth(), localMemory_setSmooth);
}
