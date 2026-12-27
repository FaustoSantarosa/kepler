// @file The ambient sensor's heights: level lines from its circle's line, on the left, to the screen's right edge, on a scale fixed for the whole game: the circle's bottom is the center of a CB, its top the farthest any air reaches and a little more (heights.extra). The CB's air and its sea are dashed; its ground and its lowest cave are not. All in ink (the north arrow is paper). They stand on rows, heights.rowLines lines' width apart, one per row at most: never one over another, always in their order.
import type { HudAmbientPlace } from './hudAmbient';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG } from './hudDraw';
import type { HudViewHeights } from './hudView';

export function hudAmbientHeight_key(heights: HudViewHeights): string {
  return [heights.most, heights.atmosphere, heights.sea, heights.surface, heights.cave].map((n) => n?.toFixed(2)).join();
}

/** The row (whole steps from the center of the CB) of each height, given from the lowest up: the nearest one, or the next free over the one below. */
export function hudAmbientHeight_rows(heights: readonly number[], perStep: number): number[] {
  let last = -Infinity;
  return heights.map((height) => (last = Math.max(last + 1, Math.round(height / perStep))));
}

export function hudAmbientHeight_draw(f: HudDrawFrame, heights: HudViewHeights, at: HudAmbientPlace): void {
  const g = f.g;
  const h = hudDraw_CONFIG.heights;
  const inner = at.r - hudDraw_CONFIG.lines.main / 2;
  const step = Math.max(1, h.line * h.rowLines);
  const lines = [
    { height: heights.cave, dashed: false },
    { height: heights.surface, dashed: false },
    { height: heights.sea, dashed: true },
    { height: heights.atmosphere, dashed: true },
  ].flatMap(({ height, dashed }) => (height === null ? [] : [{ height, dashed }])).sort((a, b) => a.height - b.height);
  const rows = hudAmbientHeight_rows(lines.map((line) => line.height), (step * heights.most * h.extra) / (2 * inner));
  g.save();
  g.lineWidth = h.line;
  g.strokeStyle = f.ink;
  for (const [i, { dashed }] of lines.entries()) {
    const y = at.y + inner - rows[i] * step;
    const x = at.x - Math.sqrt(Math.max(0, inner * inner - (y - at.y) ** 2)) - 0.5; // a hair under the circle's line: no gap
    g.setLineDash(dashed ? [h.dash, h.dashGap] : []);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(f.w, y);
    g.stroke();
  }
  g.restore();
}
