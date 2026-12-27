// @file A generated ship's tip, rules only: its shape and the battery's yellow lights on one of its sides, in one evenly spaced line (straight, curved or a circle) as robots have theirs (renderRobotLights). No 3D.
//
// The line is laid on the tip's side as if it were unrolled (a dome's side bends over) and is as big as asked or as
// there is room for. Only one side has it: the one closest to the reactor's light (renderShipReactor).
import type { RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipStackLevel } from './renderShipStack';

/** A ship's own numbers for its lights. */
export interface RenderShipTipNumbers {
  /** Battery lights in the line: even, so half of them is half the battery (what a warp takes). */
  count: number;
  /** 0 straight, 1 curved, 2 circle. */
  kind: number;
  /** Degrees from horizontal; curved: degrees the line turns from its first light to its last. */
  angle: number;
  bend: number;
  /** The line's longest side, × the tip's side from bottom to top. */
  size: number;
  /** The gap between two lights, × a light's width. */
  gapRatio: number;
  /** 3 … 8: every light is a regular polygon. */
  sides: number;
}

type RenderShipTipVector = [number, number, number];

/** Heights from the tip's foot. */
export interface RenderShipTipLights {
  radius: number;
  /** The line, light by light, on the side facing +z. */
  line: { at: RenderShipTipVector; normal: RenderShipTipVector }[];
}

const DOME_LEVELS = 6;
/** Room between a light and an edge, and the biggest light (× the tip's radius). */
const EDGE = 0.2;
const BIGGEST = 0.13;
/** Heights tried, how much smaller each try is, and how much bigger the lights must get in a plain upright line for it to be used instead. */
const PLACES = 24;
const SMALLER = 0.94;
const TRIES = 60;
const UPRIGHT = 1.3;

/** The tip's outline from its foot up: corner radii. */
export function renderShipTip_levels(tip: RenderShipPlanShip['tip'], dome: boolean): RenderShipStackLevel[] {
  const top = 1 - tip.cut; // share of the whole height that is left
  const count = dome ? DOME_LEVELS : 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    // Dome levels at even angles, so they are closer where it curves over.
    const at = dome ? Math.sin((i / count) * Math.asin(top)) : (i / count) * top;
    return { y: at * tip.height, radius: tip.radius * (dome ? Math.sqrt(Math.max(0, 1 - at * at)) : 1 - at) };
  });
}

/** The angle about the axis of the tip's side closest to `angle` (0 = the front); halfway between two, the one closer to the front. */
export function renderShipTip_facing(segments: number, angle: number): number {
  const turn = (2 * Math.PI) / segments;
  const about = Math.atan2(Math.sin(angle), Math.cos(angle)); // -π … π
  return Math.sign(about) * Math.max(0, Math.ceil(Math.abs(about) / turn - 0.5 - 1e-6)) * turn;
}

export function renderShipTip_lights(tip: RenderShipPlanShip['tip'], dome: boolean, n: RenderShipTipNumbers): RenderShipTipLights {
  const levels = renderShipTip_levels(tip, dome);
  const side = renderShipTip_side(levels, tip.segments);
  const asked = renderShipTip_fit(side, renderShipTip_line(n), n, tip.radius);
  const upright = renderShipTip_fit(side, renderShipTip_line({ ...n, kind: 0, angle: 90 }), n, tip.radius);
  const best = upright.radius > asked.radius * UPRIGHT ? upright : asked;
  const line = best.spots.map(([x, s]): RenderShipTipLights['line'][number] => {
    const { y, out, up, away } = side.at(s);
    return { at: [x, y, out], normal: [0, away, up] };
  });
  return { radius: best.radius, line };
}

interface RenderShipTipSide {
  /** From foot to top along the middle of a side. */
  long: number;
  /** At `s` along it: height, distance from the axis, the side's direction out (`up`: its part away from the axis, `away`: upward) and its half width. */
  at(s: number): { y: number; out: number; up: number; away: number; half: number };
}

function renderShipTip_side(levels: readonly RenderShipStackLevel[], segments: number): RenderShipTipSide {
  const [near, wide] = [Math.cos(Math.PI / segments), Math.sin(Math.PI / segments)];
  const strips = levels.slice(1).map((level, i) => ({ from: levels[i], to: level, long: Math.hypot(level.y - levels[i].y, (level.radius - levels[i].radius) * near) }));
  return {
    long: strips.reduce((sum, strip) => sum + strip.long, 0),
    at: (s) => {
      let left = Math.max(0, s);
      let k = 0;
      while (k < strips.length - 1 && left > strips[k].long) left -= strips[k++].long;
      const { from, to, long } = strips[k];
      const share = Math.min(1, left / long);
      const corner = from.radius + (to.radius - from.radius) * share;
      return { y: from.y + (to.y - from.y) * share, out: corner * near, up: (to.y - from.y) / long, away: ((from.radius - to.radius) * near) / long, half: corner * wide };
    },
  };
}

/** The lights' places round the line's middle, 1 apart. */
function renderShipTip_line({ count, kind, angle, bend }: RenderShipTipNumbers): [number, number][] {
  let points = Array.from({ length: count }, (_, i): [number, number] => [i - (count - 1) / 2, 0]);
  if (kind > 0 && count > 2) {
    const step = Math.min((2 * Math.PI) / count, kind === 2 ? Infinity : (bend * Math.PI) / 180 / (count - 1));
    const radius = 1 / (2 * Math.sin(step / 2));
    points = points.map(([i]): [number, number] => [radius * Math.sin(i * step), radius * Math.cos(i * step)]);
    const middle = (Math.min(...points.map((p) => p[1])) + Math.max(...points.map((p) => p[1]))) / 2;
    points = points.map(([x, y]) => [x, y - middle]);
  }
  const turn = (angle * Math.PI) / 180;
  return points.map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
}

/** The line as big as asked or as fits on the side, as near the middle of its height as it can. Spots: across, along. */
function renderShipTip_fit(side: RenderShipTipSide, line: readonly [number, number][], n: RenderShipTipNumbers, tipRadius: number): { radius: number; spots: [number, number][] } {
  const light = 0.5 / (1 + n.gapRatio); // a light's radius, with 1 from one to the next
  const span = Math.max(...line.flatMap((p) => line.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))) + 2 * light;
  let pitch = Math.min((n.size * side.long) / span, (BIGGEST * tipRadius) / light);
  let spots: [number, number][] = [];
  for (let i = 0; i < TRIES; i++, pitch *= SMALLER) {
    const room = light * pitch * (1 + EDGE);
    const renderShipTip_fits = ([x, s]: [number, number]) => s >= room && s <= side.long - room && Math.abs(x) + room <= side.at(s + room).half;
    let nearest = Infinity;
    for (let k = 1; k < PLACES; k++) {
      const middle = (side.long * k) / PLACES;
      const placed = line.map(([x, y]): [number, number] => [x * pitch, middle + y * pitch]);
      const off = Math.abs(k / PLACES - 0.4);
      if (off < nearest && placed.every(renderShipTip_fits)) [nearest, spots] = [off, placed];
    }
    if (spots.length > 0) break;
  }
  return { radius: spots.length > 0 ? light * pitch : 0, spots };
}
