// @file Long flat rectangles flying past along the line of sight, seen in a wide perspective: on screen, trapezoids that point away from the center and fade toward it. And their glitch: for a moment all of them red over dark red, aside and larger or smaller. Only maths and a 2D canvas: runs in a worker or on the page (speedLines).
import type config from './speedLines.config.json';

/**
 * The lines of speedLines.config.json. Lengths are shares of the screen's half diagonal at depth 1: `distance` from the
 * line of sight, `length` in depth, `width` across; `speed` in depth a second; `far` = depth they come from;
 * `fadeFrom`…`fadeTo` = from the center: nothing drawn, all of it. [least, most] are rolled per line.
 */
export type SpeedLinesFieldLook = (typeof config)['loading'];
/** `x`, `y`: how far aside, shares of the half diagonal; `scale`: of everything, about the center. */
export interface SpeedLinesFieldGlitch {
  color: string;
  /** Behind the lines. */
  back: string;
  x: number;
  y: number;
  scale: number;
}

interface SpeedLinesFieldLine {
  angle: number;
  distance: number;
  length: number;
  width: number;
  speed: number;
  /** Depth of its near end. */
  z: number;
}

/** Past the corners of the screen (shares of the half diagonal). */
const OUT = 1.1;
/** Nearest depth drawn: nothing passes through the eye. */
const NEAR = 0.02;

function speedLinesField_roll([least, most]: readonly number[]): number {
  return least + Math.random() * (most - least);
}

/** `anywhere`: somewhere along its way (the picture starts full), else at its start. */
function speedLinesField_line(look: SpeedLinesFieldLook, anywhere: boolean): SpeedLinesFieldLine {
  const line = { angle: Math.random() * Math.PI * 2, distance: speedLinesField_roll(look.distance), length: speedLinesField_roll(look.length), width: speedLinesField_roll(look.width), speed: Math.max(0.01, speedLinesField_roll(look.speed)), z: 0 };
  const edge = line.distance / OUT; // the depth at which it leaves the screen
  const [start, end] = [look.far, edge - line.length];
  // At their start they still wait a little, each its own time: no rows.
  line.z = anywhere ? start + (end - start) * Math.random() : start + line.speed * Math.random() * 0.5;
  return line;
}

export function speedLinesField_make(look: SpeedLinesFieldLook): SpeedLinesFieldLine[] {
  return Array.from({ length: Math.max(0, Math.round(look.count)) }, () => speedLinesField_line(look, true));
}

/** Moves them `dt` seconds and draws them on the whole canvas (cleared first), as they are or in a glitch. */
export function speedLinesField_draw(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, look: SpeedLinesFieldLook, lines: SpeedLinesFieldLine[], dt: number, glitch: SpeedLinesFieldGlitch | null = null): void {
  const half = Math.hypot(w, h) / 2;
  const cx = w / 2 + (glitch?.x ?? 0) * half;
  const cy = h * look.centerY + (glitch?.y ?? 0) * half;
  const reach = half * (glitch?.scale ?? 1);
  const color = glitch?.color ?? look.color;
  g.clearRect(0, 0, w, h);
  if (glitch) {
    g.globalAlpha = 1;
    g.fillStyle = glitch.back;
    g.fillRect(0, 0, w, h);
  }
  const from = Math.max(0, Math.min(0.98, look.fadeFrom));
  const fade = g.createRadialGradient(cx, cy, from * reach, cx, cy, Math.max(from + 0.01, look.fadeTo) * reach);
  fade.addColorStop(0, `${color}00`);
  fade.addColorStop(1, color);
  g.fillStyle = fade;
  g.globalAlpha = Math.max(0, Math.min(1, look.opacity));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    line.z -= line.speed * dt;
    const far = line.z + line.length;
    if (far < line.distance / OUT) {
      lines[i] = speedLinesField_line(look, false);
      continue;
    }
    if (far <= NEAR) continue;
    const near = Math.max(NEAR, line.z);
    const [x, y] = [Math.cos(line.angle), Math.sin(line.angle)];
    g.beginPath();
    for (const [depth, side] of [[near, 1], [far, 1], [far, -1], [near, -1]]) {
      const r = (line.distance / depth) * reach;
      const across = ((side * line.width) / 2 / depth) * reach;
      g.lineTo(cx + x * r - y * across, cy + y * r + x * across);
    }
    g.fill();
  }
}
