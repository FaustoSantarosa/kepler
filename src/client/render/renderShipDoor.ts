// @file The parametric ship's doors, rules only (decision 0063): which bottom links open, in which way each one, about which edges, how far, and which piece carries each fin or device. No 3D.
//
// Everything is seen from above in a link's own frame: the crew comes in from +z. A link opens with a face or with an
// edge there; opening with an edge turns the whole link half a side. Pieces are runs of whole sides, and each moving
// piece turns about a vertical edge of the link. The links open from the bottom up until `clearHeight` is reached.
import type { RenderShipPlanLink, RenderShipPlanRing, RenderShipPlanShip } from './renderShipPlan';
import type config from './renderShipDoor.config.json';
import { renderShipTanks_reach } from './renderShipTanks';

export type RenderShipDoorConfig = typeof config;

/** single: one side swings. double: two neighboring sides swing apart. oyster: both halves swing apart (an odd count keeps its back side still). */
export type RenderShipDoorKind = 'single' | 'double' | 'oyster';
export const renderShipDoor_EASES = ['smooth', 'heavy', 'latch', 'ratchet'] as const;

/** One link's random numbers: shares are 0 … 1. */
export interface RenderShipDoorNumbers {
  /** Index among the kinds this link may use. */
  kind: number;
  /** 1 or -1: the single door's hinge, and which of two doors takes a part standing between them. */
  side: number;
  /** From the smallest angle that lets the crew in (0) to the widest that hits nothing (1). */
  wide: number;
  seconds: number;
  /** Starts at this share of the previous link's movement. */
  follow: number;
  ease: number;
}

export interface RenderShipDoorPiece {
  /** Its sides, counted from the link's side 0. */
  sides: number[];
  /** The edge it turns about; null = it stays. */
  hinge: [number, number] | null;
  /** Fully open (radians about +y). */
  angle: number;
}

export interface RenderShipDoorLink {
  kind: RenderShipDoorKind | null;
  /** The kinds the link could use. */
  kinds: RenderShipDoorKind[];
  /** The whole link's turn about the ship's axis. */
  turn: number;
  /** The first one stays still (it may have no sides: parts on a hinge belong to it). */
  pieces: RenderShipDoorPiece[];
  /** Per fin / device / place of tanks of the link's rings: its piece. */
  finPieces: number[];
  devicePieces: number[];
  tankPieces: number[];
  /** Free width of the way in when open, in game units. */
  clear: number;
  start: number;
  seconds: number;
  ease: (typeof renderShipDoor_EASES)[number];
}

export interface RenderShipDoorPlan {
  /** Every link of the column; `kind` null = it does not open. */
  links: RenderShipDoorLink[];
  opening: number;
  /** Height of the way in, in game units. */
  height: number;
  /** Radius of the light column, and its foot and top. */
  column: { radius: number; from: number; to: number };
  seconds: number;
}

type Point = [number, number];
interface Solid {
  piece: number;
  points: Point[];
  /** Counts only for the free width: the inner ledge would touch its neighbors at rest. */
  ledge?: boolean;
  /** A fin, device or tank. */
  part?: boolean;
}

const KINDS: RenderShipDoorKind[] = ['single', 'double', 'oyster'];
/** Degrees between two tries while a door's angle is looked for. */
const STEP = 2.5;
/** Fins and devices are looked at from here outward: closer in they stand in the hull by design. */
const CLEAR_OF_HULL = 0.02;
/** Share left out at both ends of a wall, so neighbors do not touch at rest. */
const WALL_END = 0.03;
/** The heights and radius a ship is drawn with in the game (renderShipGame). */
const GAME = { minHeight: 3, maxHeight: 6, maxRadius: 1.5 };

/** How much larger the game draws this ship than its plan. */
export function renderShipDoor_scale(plan: RenderShipPlanShip): number {
  const top = plan.tip.y + plan.tip.height * (1 - plan.tip.cut);
  const widest = Math.max(plan.plate.radius, ...plan.links.map((l) => l.radius));
  return Math.min(GAME.maxRadius / widest, Math.max(GAME.minHeight, Math.min(GAME.maxHeight, top)) / top);
}

/** The whole ship's doors. `numbers`: one per link of the column. */
export function renderShipDoor_make(plan: RenderShipPlanShip, numbers: RenderShipDoorNumbers[], c: RenderShipDoorConfig): RenderShipDoorPlan {
  const scale = renderShipDoor_scale(plan);
  const { links } = plan;
  const inner = Math.min(...links.map((l) => renderShipDoor_rim(l) * Math.cos(Math.PI / l.segments) - c.wall));
  const column = { radius: Math.max(0.05, inner * c.column), from: plan.plate.y + plan.plate.height, to: plan.tip.y };
  let opening = 0;
  let height = 0;
  while (opening < links.length && height < c.clearHeight) height += links[opening++].height * scale;

  const need = c.clearWidth / scale;
  const renderShipDoor_try = (i: number, loose: boolean) => renderShipDoor_kinds(links[i].segments).map((kind) => renderShipDoor_swing(plan, i, kind, numbers[i], need, column.radius, loose, c));
  // The crew must get in: a link whose fins or devices would stop every door too early lets them pass through each other.
  const swings = links.slice(0, opening).map((_, i) => {
    const strict = renderShipDoor_try(i, false);
    return strict.some((s) => s.clear >= need) ? strict : renderShipDoor_try(i, true);
  });
  // All maneuvering rings stand in line, so their links turn together: they all open with a face, or all with an edge.
  const rings = plan.maneuverLinks.filter((i) => i < opening);
  const renderShipDoor_worst = (edge: boolean) => Math.min(need, ...rings.map((i) => Math.max(0, ...swings[i].filter((s) => s.edge === edge).map((s) => s.clear))));
  if (Math.max(renderShipDoor_worst(false), renderShipDoor_worst(true)) < need) for (const i of rings) swings[i] = renderShipDoor_try(i, true);
  const fronts = [false, true].map((edge) => ({ edge, clear: renderShipDoor_worst(edge) }));
  const best = Math.max(...fronts.map((f) => f.clear));
  const allowed = fronts.filter((f) => f.clear >= best - 1e-6).map((f) => f.edge);

  let ringEdge: boolean | null = null;
  let start = 0;
  let before = 0;
  const made = links.map((link, i): RenderShipDoorLink => {
    if (i >= opening) return renderShipDoor_still(link);
    const isRing = rings.includes(i);
    const fits = swings[i].filter((s) => !isRing || (ringEdge === null ? allowed.includes(s.edge) : s.edge === ringEdge));
    const widest = Math.max(...fits.map((s) => s.clear));
    const good = fits.filter((s) => s.clear >= Math.min(need, widest) - 1e-6);
    const n = numbers[i];
    const swing = good[Math.min(good.length - 1, Math.max(0, Math.round(n.kind)))];
    if (isRing) ringEdge = swing.edge;
    if (i > 0) start += before * n.follow;
    before = n.seconds;
    return {
      kind: swing.kind, kinds: good.map((s) => s.kind), turn: swing.edge ? Math.PI / link.segments : 0, pieces: swing.pieces,
      finPieces: swing.finPieces, devicePieces: swing.devicePieces, tankPieces: swing.tankPieces, clear: swing.clear * scale, start, seconds: n.seconds,
      ease: renderShipDoor_EASES[Math.min(renderShipDoor_EASES.length - 1, Math.max(0, Math.round(n.ease)))],
    };
  });
  // The rings of links that stay closed follow the ones that open.
  if (ringEdge) for (const i of plan.maneuverLinks) made[i].turn = Math.PI / links[i].segments;
  return { links: made, opening, height, column, seconds: Math.max(...made.slice(0, opening).map((l) => l.start + l.seconds)) };
}

/** The ways a link of this many sides can open. On 3 sides two swinging sides are the oyster. */
export function renderShipDoor_kinds(segments: number): RenderShipDoorKind[] {
  return KINDS.filter((kind) => kind !== 'double' || segments > 3);
}

/** How far a link is open (0 … 1) at `at` (0 … 1) of its own movement. */
export function renderShipDoor_ease(ease: RenderShipDoorLink['ease'], at: number): number {
  const t = Math.min(1, Math.max(0, at));
  const renderShipDoor_smooth = (x: number) => x * x * (3 - 2 * x);
  if (ease === 'heavy') return t * t * t * (4 - 3 * t);
  // The lock gives a little, waits, then the door swings.
  if (ease === 'latch') return t < 0.15 ? 0.06 * renderShipDoor_smooth(t / 0.15) : t < 0.4 ? 0.06 : 0.06 + 0.94 * renderShipDoor_smooth((t - 0.4) / 0.6);
  if (ease === 'ratchet') return Math.min(1, (Math.floor(t * 5) + renderShipDoor_smooth(Math.min(1, (t * 5 - Math.floor(t * 5)) * 1.6))) / 5);
  return renderShipDoor_smooth(t);
}

/** Corner radius of a link's narrower end, chamfer taken off. */
export function renderShipDoor_rim(link: RenderShipPlanLink): number {
  return link.radius - Math.max(link.chamferTop, link.chamferBottom) / Math.cos(Math.PI / link.segments);
}

function renderShipDoor_still(link: RenderShipPlanLink): RenderShipDoorLink {
  return {
    kind: null, kinds: [], turn: 0, pieces: [{ sides: Array.from({ length: link.segments }, (_, i) => i), hinge: null, angle: 0 }],
    finPieces: link.fins?.angles.map(() => 0) ?? [], devicePieces: link.maneuver?.angles.map(() => 0) ?? [], tankPieces: link.tanks?.angles.map(() => 0) ?? [], clear: 0, start: 0, seconds: 0, ease: 'smooth',
  };
}

/** One way of opening one link: its pieces, who carries what, and the angle. `loose`: only walls stop a door, not fins and devices. */
function renderShipDoor_swing(plan: RenderShipPlanShip, index: number, kind: RenderShipDoorKind, n: RenderShipDoorNumbers, need: number, core: number, loose: boolean, c: RenderShipDoorConfig) {
  const link = plan.links[index];
  const { segments, radius } = link;
  const side = (2 * Math.PI) / segments;
  const edge = kind !== 'single';
  const turn = edge ? side / 2 : 0;
  const renderShipDoor_corner = (angle: number, r = radius): Point => [Math.sin(angle) * r, Math.cos(angle) * r];
  // Moving pieces: how many sides each, and the edge (by its angle) it hangs on.
  const wide = kind === 'oyster' ? Math.floor(segments / 2) : 1;
  const doors = (kind === 'single' ? [n.side] : [1, -1]).map((way) => ({
    way, sides: Array.from({ length: wide }, (_, i) => (kind === 'single' ? 0 : way > 0 ? i : segments - 1 - i)),
    hinge: way * (kind === 'single' ? side / 2 : wide * side),
  }));
  const moving = doors.flatMap((d) => d.sides);
  const pieces: RenderShipDoorPiece[] = [
    { sides: Array.from({ length: segments }, (_, i) => i).filter((i) => !moving.includes(i)), hinge: null, angle: 0 },
    ...doors.map((d) => ({ sides: d.sides, hinge: renderShipDoor_corner(d.hinge), angle: d.way })),
  ];
  const renderShipDoor_of = (sideIndex: number) => pieces.findIndex((p) => p.sides.includes(((sideIndex % segments) + segments) % segments));
  /** The piece of whatever stands at an angle of the ring: on a face its own; on an edge the hinge holds it still, else a door takes it. */
  const renderShipDoor_carrier = (ring: RenderShipPlanRing, angle: number): number => {
    const place = Math.round(angle / side - (ring.onEdges ? 0.5 : 0));
    if (!ring.onEdges) return renderShipDoor_of(place);
    const at = angle + turn;
    if (doors.some((d) => Math.cos(at - d.hinge) > 1 - 1e-6)) return 0;
    const [a, b] = [renderShipDoor_of(place), renderShipDoor_of(place + 1)];
    return a && b && a !== b ? (n.side > 0 ? a : b) : Math.max(a, b);
  };
  const devicePieces = link.maneuver?.angles.map((a) => renderShipDoor_carrier(link.maneuver as RenderShipPlanRing, a)) ?? [];
  const finPieces = link.fins?.angles.map((a) => renderShipDoor_carrier(link.fins as RenderShipPlanRing, a)) ?? [];
  const tankPieces = link.tanks?.angles.map((a) => renderShipDoor_carrier(link.tanks as RenderShipPlanRing, a)) ?? [];

  const solids: Solid[] = [];
  const lean = Math.cos(side / 2);
  const ledges = renderShipDoor_ledges(plan, index, c.wall);
  const ledge = Math.min(...ledges);
  for (let i = 0; i < segments; i++) {
    const [a, b] = [(i - 0.5) * side + turn, (i + 0.5) * side + turn];
    const piece = renderShipDoor_of(i);
    const renderShipDoor_wall = (inside: number): Point[] => {
      const [p, q, r, s] = [renderShipDoor_corner(a), renderShipDoor_corner(b), renderShipDoor_corner(b, inside), renderShipDoor_corner(a, inside)];
      const renderShipDoor_mix = (u: Point, v: Point, t: number): Point => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
      return [renderShipDoor_mix(p, q, WALL_END), renderShipDoor_mix(q, p, WALL_END), renderShipDoor_mix(r, s, WALL_END), renderShipDoor_mix(s, r, WALL_END)];
    };
    solids.push({ piece, points: renderShipDoor_wall(radius - c.wall / lean) });
    if (piece) solids.push({ piece, ledge: true, points: renderShipDoor_wall(ledge) });
  }
  const renderShipDoor_stand = (piece: number, ring: RenderShipPlanRing, angle: number, from: number, to: number, out: number): void => {
    const [s, k] = [Math.sin(angle + turn), Math.cos(angle + turn)];
    const renderShipDoor_at = (x: number, d: number): Point => [s * (ring.distance + d) + k * x, k * (ring.distance + d) - s * x];
    solids.push({ piece, part: true, points: [renderShipDoor_at(from, CLEAR_OF_HULL), renderShipDoor_at(to, CLEAR_OF_HULL), renderShipDoor_at(to, out), renderShipDoor_at(from, out)] });
  };
  const { device } = plan;
  link.maneuver?.angles.forEach((a, i) => renderShipDoor_stand(devicePieces[i], link.maneuver as RenderShipPlanRing, a, -device.width / 2, device.width / 2, device.base.height + device.nozzle.height));
  link.fins?.angles.forEach((a, i) => {
    for (const wing of link.fins?.wings ?? []) {
      const half = Math.max(wing.bottomThickness, wing.topThickness) / 2;
      for (const way of wing.x > 0 ? [1, -1] : [1]) renderShipDoor_stand(finPieces[i], link.fins as RenderShipPlanRing, a, way * wing.x - half, way * wing.x + half, Math.max(wing.outerTop.z, wing.outerBottom.z));
    }
  });

  for (const { from, to, out } of link.tanks?.tanks.map((tank) => renderShipTanks_reach(tank, link.tanks?.across ?? false)) ?? []) link.tanks?.angles.forEach((a, i) => renderShipDoor_stand(tankPieces[i], link.tanks as RenderShipPlanRing, a, from, to, out));

  // Opens step by step until something is hit; the angles that let the crew in are the ones to draw from.
  const tries: { angle: number; clear: number }[] = [];
  for (let degrees = STEP; degrees <= c.maxAngle; degrees += STEP) {
    const angle = (degrees * Math.PI) / 180;
    const posed = solids.map((s) => ({ ...s, points: s.piece ? s.points.map((p) => renderShipDoor_turn(p, pieces[s.piece].hinge as Point, pieces[s.piece].angle * angle)) : s.points }));
    const hard = posed.filter((s) => !s.ledge && !(loose && s.part));
    if (hard.some((a) => a.piece && hard.some((b) => b.piece !== a.piece && !renderShipDoor_apart(a.points, b.points)))) break;
    // The way in ends at the light column (or where the walls are narrower than it).
    tries.push({ angle, clear: renderShipDoor_free(posed, Math.min(core, radius * lean * 0.9)) });
  }
  const enough = tries.filter((t) => t.clear >= need);
  const widest = tries.reduce((a, b) => (b.clear > a.clear ? b : a), { angle: 0, clear: 0 });
  const chosen = enough.length ? enough[Math.round(Math.min(1, Math.max(0, n.wide)) * (enough.length - 1))] : widest;
  for (const piece of pieces) piece.angle *= chosen.angle;
  return { kind, edge, pieces, finPieces, devicePieces, tankPieces, clear: chosen.clear };
}

/** Corner radii of the holes in a link's bottom and top: its walls, plus a ledge as far as its neighbor there is narrower. */
export function renderShipDoor_ledges(plan: RenderShipPlanShip, index: number, wall: number): [number, number] {
  const link = plan.links[index];
  const { plate, tip } = plan;
  const own = renderShipDoor_rim(link) - wall / Math.cos(Math.PI / link.segments);
  const renderShipDoor_reach = (other: RenderShipPlanLink | undefined, rim: number): number => (other ? rim * Math.cos(Math.PI / other.segments) : rim) - wall;
  const [under, over] = [plan.links[index - 1], plan.links[index + 1]];
  const below = under ? renderShipDoor_reach(under, renderShipDoor_rim(under)) : renderShipDoor_reach(undefined, plate.segments === 2 ? Math.min(plate.radius, plate.width / 2) : plate.radius * Math.cos(Math.PI / plate.segments));
  const above = over ? renderShipDoor_reach(over, renderShipDoor_rim(over)) : renderShipDoor_reach(undefined, tip.radius * Math.cos(Math.PI / tip.segments));
  return [Math.max(0.02, Math.min(own, below)), Math.max(0.02, Math.min(own, above))];
}

/** A point turned about a vertical edge, the way three.js turns about +y. */
function renderShipDoor_turn([x, z]: Point, [hx, hz]: Point, angle: number): Point {
  const [s, k] = [Math.sin(angle), Math.cos(angle)];
  return [hx + (x - hx) * k + (z - hz) * s, hz - (x - hx) * s + (z - hz) * k];
}

/** Two convex shapes that do not overlap: a side of one has the whole other one outside. */
function renderShipDoor_apart(a: Point[], b: Point[]): boolean {
  return [[a, b], [b, a]].some(([m]) => m.some((p, i) => {
    const q = m[(i + 1) % m.length];
    const renderShipDoor_along = (points: Point[]) => points.map(([x, z]) => x * (q[1] - p[1]) - z * (q[0] - p[0]));
    const [u, v] = [renderShipDoor_along(a), renderShipDoor_along(b)];
    return Math.max(...u) <= Math.min(...v) + 1e-6 || Math.max(...v) <= Math.min(...u) + 1e-6;
  }));
}

/** Width of the widest straight way in along the axis, from outside to `depth` before the middle. */
function renderShipDoor_free(solids: Solid[], depth: number): number {
  let half = Infinity;
  for (const { points } of solids) {
    const xs: number[] = [];
    points.forEach(([x, z], i) => {
      if (z >= depth) xs.push(x);
      const [x2, z2] = points[(i + 1) % points.length];
      if (z >= depth !== z2 >= depth) xs.push(x + ((x2 - x) * (depth - z)) / (z2 - z));
    });
    if (!xs.length) continue;
    const [low, high] = [Math.min(...xs), Math.max(...xs)];
    half = Math.min(half, low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high)));
  }
  return half === Infinity ? 0 : half * 2;
}
