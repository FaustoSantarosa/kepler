// @file Where the solar system map's suns, planets and moons go: along the system curve on foot; inside a ship or dome, the same distances and sizes (times `chart.scale`) seen from above, every body at its real angle, the whole turned so the player is straight below the suns; and anywhere between.
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_along, hudDraw_arcAt, hudDraw_bodyRadius } from './hudDraw';
import type { HudViewBody, HudViewSpot, HudViewSystem } from './hudView';

type Frame = Omit<HudDrawFrame, 'g'>;

export interface HudChartPoint {
  x: number;
  y: number;
}

export interface HudChartCircle extends HudChartPoint {
  r: number;
}

export interface HudChartBody extends HudChartCircle {
  body: HudViewBody;
  /** A planet (on the curve), not a moon. */
  onLine: boolean;
  /** Its place in `bodies` of the planet it goes round (−1: a planet). */
  parent: number;
  /** Pixels from the suns (planets, along the curve) or from its planet (moons), before the scale. */
  away: number;
}

export interface HudChart {
  /** 0 along the curve … 1 seen from above. */
  spread: number;
  /** What every size is multiplied by now. */
  scale: number;
  /** The orbits' center. */
  center: HudChartPoint;
  suns: HudChartCircle[];
  bodies: HudChartBody[];
  /** The player seen from above, and the crew's ship when it is somewhere else. */
  me: HudChartPoint;
  ship: HudChartPoint | null;
  /** Where the player's ship points, on the screen: 1 long along the orbits' plane, 0 straight up or down from it. */
  nose: HudChartPoint;
}

/** The player's place seen from above, unturned: it follows the real one a little behind, so a leap (a launch, a warp) is a move. */
let shown = { x: 0, y: 1, noseX: 0, noseY: 0, at: -Infinity };

function hudChart_lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** An offset on its way to another by its length and its angle (the short way round): a circle's path, not a cut through it. */
function hudChart_swing(a: HudChartPoint, b: HudChartPoint, t: number): HudChartPoint {
  if (t >= 1) return b;
  const from = Math.atan2(a.y, a.x);
  const turn = Math.atan2(b.y, b.x) - from;
  const angle = from + Math.atan2(Math.sin(turn), Math.cos(turn)) * t;
  const length = hudChart_lerp(Math.hypot(a.x, a.y), Math.hypot(b.x, b.y), t);
  return { x: Math.cos(angle) * length, y: Math.sin(angle) * length };
}

/** Where the suns are (arc from the top), and the farthest orbit: as spaced, and in pixels along the curve. */
function hudChart_span(f: Frame, system: HudViewSystem): { end: number; far: number; length: number } {
  const s = hudDraw_CONFIG.system;
  const c = f.curves;
  const end = hudDraw_arcAt(c, c.system, f.w * (1 - s.spanEndRight));
  return { end, far: Math.max(1, ...system.planets.map((p) => hudChart_spaced(p.orbit))), length: end - hudDraw_arcAt(c, c.system, f.w * s.spanStart) };
}

function hudChart_spaced(orbit: number): number {
  const { spacing } = hudDraw_CONFIG.system;
  return spacing === 'log' ? Math.log1p(orbit) : spacing === 'sqrt' ? Math.sqrt(orbit) : orbit;
}

/** Planets on the curve, moons stacked below them. */
function hudChart_landed(f: Frame, system: HudViewSystem): HudChartBody[] {
  const s = hudDraw_CONFIG.system;
  const { end, far, length } = hudChart_span(f, system);
  const out: HudChartBody[] = [];
  for (const planet of system.planets) {
    const away = (hudChart_spaced(planet.orbit) / far) * length;
    const at = hudDraw_along(f.curves, f.curves.system, end - away);
    const r = hudDraw_bodyRadius(planet.size / 2, s.planetScale);
    const parent = out.length;
    out.push({ x: at.x, y: at.y, r, body: planet, onLine: true, parent: -1, away });
    let y = at.y + r;
    for (const moon of planet.moons) {
      const mr = hudDraw_bodyRadius(moon.size / 2, s.moonScale);
      y += s.moonGap + mr;
      out.push({ x: at.x, y, r: mr, body: moon, onLine: false, parent, away: y - at.y });
      y += mr;
    }
  }
  return out;
}

/** Suns, to scale: the largest centered on the curve, each smaller one centered on the edge of the one before it: outward on the curve, toward where it really is from above. */
function hudChart_suns(f: Frame, system: HudViewSystem, center: HudChartPoint, spread: number, scale: number, turn: number): HudChartCircle[] {
  const c = f.curves;
  const { angle } = hudDraw_along(c, c.system, hudChart_span(f, system).end);
  const sorted = system.suns.map((radius, i) => ({ r: hudDraw_bodyRadius(radius, hudDraw_CONFIG.system.sunScale), at: system.sunSpots[i] ?? { x: 0, z: 0 } })).sort((a, b) => b.r - a.r);
  const out: HudChartCircle[] = [];
  sorted.forEach(({ r, at }, i) => {
    const before = out[i - 1];
    if (!before) return void out.push({ ...center, r: r * scale });
    const real = Math.atan2(at.z - sorted[i - 1].at.z, at.x - sorted[i - 1].at.x) + turn;
    const step = hudChart_swing({ x: Math.sin(angle) * before.r, y: -Math.cos(angle) * before.r }, { x: Math.cos(real) * before.r, y: Math.sin(real) * before.r }, spread);
    out.push({ x: before.x + step.x, y: before.y + step.y, r: r * scale });
  });
  return out;
}

/**
 * A real place seen from above, unturned and before the scale. Orbits are true to one scale, but moons are drawn farther
 * out than they are: near a planet a place is moved out as its moons are, less and less away from it.
 */
function hudChart_spot(spot: HudViewSpot, bodies: HudChartBody[], from: HudChartPoint[], perUnit: number): HudChartPoint {
  if ('body' in spot) return from[bodies.findIndex((p) => p.body.index === spot.body)] ?? { x: 0, y: 1 };
  const length = Math.hypot(spot.x, spot.z) || 1;
  // As the orbits are spaced (linear, sqrt or log).
  const reach = hudChart_spaced(length) * perUnit;
  const out = { x: (spot.x / length) * reach, y: (spot.z / length) * reach };
  bodies.forEach((planet, i) => {
    if (planet.parent >= 0) return;
    const { orbit } = planet.body;
    const local = (hudChart_spaced(orbit) * perUnit) / Math.max(1, orbit);
    const dx = spot.x - Math.cos(planet.body.angle) * orbit;
    const dz = spot.z - Math.sin(planet.body.angle) * orbit;
    const far = Math.hypot(dx, dz) || 1;
    const knots = [{ real: planet.body.size / 2, drawn: 0 }, ...bodies.filter((m) => m.parent === i).map((m) => ({ real: m.body.orbit, drawn: m.away }))];
    const last = knots[knots.length - 1];
    let more: number;
    if (far >= last.real) more = (last.drawn - last.real * local) * Math.max(0, 1 - (far / last.real - 1) / 1.5);
    else {
      const k = Math.max(1, knots.findIndex((knot) => knot.real > far));
      const [a, b] = [knots[k - 1], knots[k]];
      more = (b ? a.drawn + (b.drawn - a.drawn) * Math.max(0, (far - a.real) / Math.max(0.01, b.real - a.real)) : 0) - far * local;
    }
    out.x += (dx / far) * more;
    out.y += (dz / far) * more;
  });
  return out;
}

/** Where the suns' middle goes: `centerRight` times the farthest orbit (its moons too) and the margin from the right edge, and as far down as keeps every sun the margin from the top however they turn. */
function hudChart_goal(f: Frame, system: HudViewSystem, landed: HudChartBody[]): HudChartPoint {
  const { margin } = hudDraw_CONFIG.layout;
  const { scale, centerRight } = hudDraw_CONFIG.chart;
  const far = Math.max(0, ...landed.map((p) => (p.parent < 0 ? 0 : landed[p.parent].away) + p.away + p.r));
  let edge = 0; // each sun's middle is on the edge of the one before
  let high = 0;
  for (const r of system.suns.map((radius) => hudDraw_bodyRadius(radius, hudDraw_CONFIG.system.sunScale)).sort((a, b) => b - a)) {
    high = Math.max(high, edge + r);
    edge += r;
  }
  return { x: f.w - margin - far * scale * centerRight, y: margin + high * scale };
}

export function hudChart_of(f: Frame, system: HudViewSystem, spread: number): HudChart {
  const chart = hudDraw_CONFIG.chart;
  const c = f.curves;
  const landed = hudChart_landed(f, system);
  const { end, far, length } = hudChart_span(f, system);
  const start = hudDraw_along(c, c.system, end);
  if (spread <= 0) {
    shown.at = -Infinity;
    return { spread: 0, scale: 1, center: start, suns: hudChart_suns(f, system, start, 0, 1, 0), bodies: landed, me: landed.find((p) => p.body.current) ?? start, ship: null, nose: { x: 0, y: 0 } };
  }
  const scale = hudChart_lerp(1, chart.scale, spread);
  // Seen from above, unturned: x right, z down the screen.
  const flat: HudChartPoint[] = [];
  for (const p of landed) {
    const base = p.parent < 0 ? { x: 0, y: 0 } : flat[p.parent];
    flat.push({ x: base.x + Math.cos(p.body.angle) * p.away, y: base.y + Math.sin(p.body.angle) * p.away });
  }
  const real = hudChart_spot(system.me, landed, flat, length / far);
  const dt = f.time - shown.at;
  const lean = dt > 1 || dt < 0 ? 1 : 1 - Math.exp(-dt * chart.follow);
  const nose = system.nose ?? { x: shown.noseX, z: shown.noseY }; // out of the ship: it shrinks as it was
  shown = {
    x: hudChart_lerp(shown.x, real.x, lean), y: hudChart_lerp(shown.y, real.y, lean),
    noseX: hudChart_lerp(shown.noseX, nose.x, lean), noseY: hudChart_lerp(shown.noseY, nose.z, lean), at: f.time,
  };
  const turn = Math.PI / 2 - Math.atan2(shown.y, shown.x);
  const goal = hudChart_goal(f, system, landed);
  const center = { x: hudChart_lerp(start.x, goal.x, spread), y: hudChart_lerp(start.y, goal.y, spread) };
  const hudChart_turned = (p: HudChartPoint, size: number): HudChartPoint => ({
    x: (p.x * Math.cos(turn) - p.y * Math.sin(turn)) * size, y: (p.x * Math.sin(turn) + p.y * Math.cos(turn)) * size,
  });
  // Each body's offset from what it goes round, on its way from the curve to its real angle.
  const offsets = landed.map((p, i) => {
    const base = p.parent < 0 ? start : landed[p.parent];
    const flatBase = p.parent < 0 ? { x: 0, y: 0 } : flat[p.parent];
    return hudChart_swing({ x: p.x - base.x, y: p.y - base.y }, hudChart_turned({ x: flat[i].x - flatBase.x, y: flat[i].y - flatBase.y }, chart.scale), spread);
  });
  // The body the player is on goes straight to its place under the suns; if a moon, its planet keeps beside it.
  const here = landed.findIndex((p) => p.body.current);
  const places: HudChartPoint[] = [];
  if (here >= 0) {
    const to = hudChart_turned(flat[here], chart.scale);
    const straight = { x: hudChart_lerp(landed[here].x, goal.x + to.x, spread), y: hudChart_lerp(landed[here].y, goal.y + to.y, spread) };
    const { parent } = landed[here];
    if (parent < 0) places[here] = straight;
    else places[parent] = { x: straight.x - offsets[here].x, y: straight.y - offsets[here].y };
  }
  landed.forEach((p, i) => {
    const base = p.parent < 0 ? center : places[p.parent];
    places[i] ??= { x: base.x + offsets[i].x, y: base.y + offsets[i].y };
  });
  const hudChart_seen = (p: HudChartPoint): HudChartPoint => {
    const at = hudChart_turned(p, chart.scale);
    return { x: goal.x + at.x, y: goal.y + at.y };
  };
  const me = here >= 0 && spread < 1 ? places[here] : hudChart_seen(shown);
  return {
    spread, scale, center,
    suns: hudChart_suns(f, system, center, spread, scale, turn),
    bodies: landed.map((p, i) => ({ ...p, ...places[i], r: p.r * scale })),
    // Far out it stays on the screen.
    me: { x: me.x, y: Math.min(me.y, f.h - hudDraw_CONFIG.layout.margin - hudDraw_CONFIG.system.spaceSize) },
    ship: system.ship ? hudChart_seen(hudChart_spot(system.ship, landed, flat, length / far)) : null,
    nose: hudChart_turned({ x: shown.noseX, y: shown.noseY }, spread),
  };
}
