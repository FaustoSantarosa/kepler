// @file The look of every dialog box (start, waiting room, the robot's introduction, pause, controls, the end): turns dialogBox.config.json into CSS (and the comm bars' name look into the name tags').
//
// A dialog is `<div class="dialog" data-dialog="pause">`; the parts that can be moved or hidden carry `data-item`.
// The fixed rules are in dialogBox.css; colors, sizes, side of the screen and the order of the parts come from the
// config, edited live in the dialog lab (dev/lab/dialogs.html), which calls dialogBox_apply after each change.
import config from './dialogBox.config.json';
import { hudDraw_CONFIG, hudDraw_size } from './hudDraw';

/** The live config (the dialog lab edits it in place). */
export const dialogBox_CONFIG = config;

export type DialogBoxName = 'start' | 'waiting' | 'pause' | 'controls' | 'gameOver' | 'intro';

/** Narrower windows than this show every dialog in the middle, full width (dialogBox.css has the same number). */
const NARROW = 760;

let sheet: HTMLStyleElement | null = null;

/** Writes the config's CSS (again). */
export function dialogBox_apply(): void {
  if (!sheet) {
    sheet = document.createElement('style');
    document.head.append(sheet);
  }
  const { look, button, place, order, introKeys } = dialogBox_CONFIG;
  const { comm, colors } = hudDraw_CONFIG;
  const size = hudDraw_size();
  const rules = [`:root {
    --dialog-back: ${dialogBox_rgba(look.background, look.backgroundOpacity)}; --dialog-text: ${look.text}; --dialog-soft: ${look.softOpacity};
    --dialog-font: ${look.textSize}px; --dialog-title: ${look.titleSize}px; --dialog-pad: ${look.padding}px; --dialog-gap: ${look.gap}px;
    --dialog-radius: ${look.radius}px; --dialog-border: ${look.border}px solid ${look.borderColor}; --dialog-margin: ${place.margin}px;
    --dialog-row: ${dialogBox_rgba(look.text, look.rowOpacity)}; --dialog-row-height: ${look.rowHeight}px;
    --dialog-needed: ${look.needed}; --dialog-ready: ${look.ready}; --dialog-veil: ${dialogBox_rgba(look.veil, look.veilOpacity)};
    --dialog-button: ${button.color}; --dialog-button-text: ${button.textColor}; --dialog-button-height: ${button.height}px;
    --dialog-button-radius: ${button.radius}px; --dialog-button-edge: ${button.edge}px; --dialog-button-edge-color: ${button.edgeColor};
    --dialog-button-soft: ${dialogBox_rgba(look.text, button.secondaryOpacity)}; --dialog-button-off: ${button.disabledOpacity};
    --tag-font: ${comm.font * size}px; --tag-height: ${comm.width * size}px; --tag-pad: ${comm.labelPad * size}px; --tag-radius: ${comm.radius * size}px; --tag-back: ${colors.ink};
    --intro-bottom: ${introKeys.bottom}px; --intro-gap: ${introKeys.gap}px; --intro-name-gap: ${introKeys.nameGap}px; --intro-done: ${introKeys.doneOpacity}; --intro-key: ${hudDraw_CONFIG.keys.size * size}px;
  }`];
  for (const name of ['start', 'waiting', 'pause', 'controls', 'gameOver', 'intro'] as const) {
    const { side, width } = place[name];
    const margin = side === 'left' ? `0 auto 0 ${place.margin}px` : side === 'right' ? `0 ${place.margin}px 0 auto` : '0 auto';
    rules.push(`.dialog[data-dialog="${name}"] { width: ${width}px; margin: ${margin}; }`);
  }
  for (const [name, items] of Object.entries(order)) {
    for (const [item, at] of Object.entries(items)) {
      rules.push(`.dialog[data-dialog="${name}"] > [data-item="${item}"] { ${at > 0 ? `order: ${Math.round(at)}` : 'display: none !important'}; }`);
    }
  }
  sheet.textContent = rules.join('\n');
}

/** How much of the window's left and right a dialog keeps for itself (CSS pixels), so a 3D view can center in the rest. */
export function dialogBox_covers(name: DialogBoxName): { left: number; right: number } {
  const { side, width } = dialogBox_CONFIG.place[name];
  const covered = window.innerWidth < NARROW ? 0 : width + dialogBox_CONFIG.place.margin;
  return { left: side === 'left' ? covered : 0, right: side === 'right' ? covered : 0 };
}

/** "#rrggbb" and an opacity 0..1 as a CSS color. */
function dialogBox_rgba(hex: string, opacity: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${opacity})`;
}
