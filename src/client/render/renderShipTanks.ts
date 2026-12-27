// @file A generated ship's oxygen tanks (its life support), rules only: which faces or edges of a link are free for them, how much room there is, and from a ring's numbers the 1-4 tanks of each place, their sizes, spots and lights. No 3D.
//
// Every place of a ring carries the same tanks, but one place's tanks are each their own: other sizes and shapes, and
// not mirrored. All of a ring lie along the ship or all across it. A tank has no base: it is sunk a little into the
// hull. In a place's frame z points outward from the middle of the face (or from the edge), y up from the middle of
// the vertical face, x sideways. They take what fins and maneuvering devices leave (user 2026-12-27, decision 0105).

import type { RenderShipPlanLink } from './renderShipPlan';

/** One tank's own numbers. */
export interface RenderShipTanksTankNumbers {
  /** Corner radius, % of the link's radius. */
  radius: number;
  /** % of the room along it. */
  length: number;
  /** Where it is in what its length leaves free: -100 … 100. */
  place: number;
  sides: number;
  /** Index in renderShipTanks_ENDS. */
  ends: number;
  /** How far an end that is not flat goes, × the radius. */
  endLength: number;
  /** % of the half that faces the hull that is inside it. */
  sink: number;
  lights: number;
}

/** One link's numbers. */
export interface RenderShipTanksNumbers {
  /** 0 … 99: tanks when under the config's chance; of a ship without any, the link with the lowest has them. */
  roll: number;
  /** Which of the free symmetrical rings: a share 0 ≤ s < 1. */
  set: number;
  onEdges: boolean;
  across: boolean;
  count: number;
  /** Where the row of tanks is in the room it leaves free: -100 … 100. */
  offset: number;
  /** % of that free room that goes between the tanks. */
  spread: number;
  tanks: RenderShipTanksTankNumbers[];
  /** No tank is smaller, as far as there is room. */
  least: { radius: number; length: number };
}

/** The lights of every tank of a ship. */
export interface RenderShipTanksLights {
  /** 3 … 8: a regular polygon. */
  sides: number;
  /** × the room there is. */
  size: number;
  /** The gap between two, × a light's width. */
  gapRatio: number;
}

/** What tanks take from their link. */
export interface RenderShipTanksPlace {
  onEdges: boolean;
  segments: number;
  radius: number;
  /** Room sideways and up. */
  wide: number;
  tall: number;
}

export interface RenderShipTanksTank {
  /** Its middle. */
  x: number;
  y: number;
  z: number;
  /** About y: beside an edge a tank turns to its own face. */
  tilt: number;
  radius: number;
  length: number;
  sides: number;
  ends: RenderShipTanksEnd;
  /** Of each end, inside the length. */
  endLength: number;
  lights: number;
}

/** A link's tanks, before they stand round it. */
export interface RenderShipTanksRing {
  onEdges: boolean;
  /** Which faces or edges, from 0. */
  set: number[];
  /** They lie across the ship, not along it. */
  across: boolean;
  /** Of each place. */
  tanks: RenderShipTanksTank[];
  /** How far they reach to either side of their place's middle. */
  half: number;
}

export const renderShipTanks_ENDS = ['flat', 'dome', 'bevel', 'cone'] as const;
export type RenderShipTanksEnd = (typeof renderShipTanks_ENDS)[number];
export const renderShipTanks_MAX = 4;
/** Of the room, what tanks may fill, and the gap between two (× a tank's width). */
const FILL = 0.96;
const GAP = 0.06;
/** A tank's radius at most, × its length: it stays longer than wide. */
const STOUT = 0.4;
/** Thinner tanks are not made while there are others. */
const THIN = 0.035;
/** Deepest into the hull: less than the wall of a ship with doors, so none shows inside. */
const DEEPEST = 0.03;
/** Each end at most, × the length. */
const END = 0.28;
/** Less room than this is no place for tanks. */
const LEAST = 0.08;
/** Fewest lights, and the smallest a light gets before there are fewer of them (renderShipTanksCount). */
export const renderShipTanks_FEWEST = 2;
export const renderShipTanks_SMALLEST = 0.015;

/** A link's tanks on one of the symmetrical rings (`sets`) of free faces or edges, the other kind when the asked one has none; null = no room. `side`: length of one side of the link. */
export function renderShipTanks_ring(link: RenderShipPlanLink, n: RenderShipTanksNumbers, deviceWidth: number, side: number, sets: number[][]): RenderShipTanksRing | null {
  const { maneuver, fins, segments, radius } = link;
  const turn = (2 * Math.PI) / segments;
  for (const onEdges of [n.onEdges, !n.onEdges]) {
    const taken = [...(fins?.onEdges === onEdges ? fins.set : []), ...(maneuver?.onEdges === onEdges ? maneuver.angles.map((a) => Math.round(a / turn - (onEdges ? 0.5 : 0))) : [])];
    const free = sets.filter((set) => !set.some((place) => taken.includes(place)));
    const beside = [maneuver && maneuver.onEdges !== onEdges ? deviceWidth / 2 : 0, ...(fins && fins.onEdges !== onEdges ? fins.wings.map((w) => w.x + Math.max(w.bottomThickness, w.topThickness) / 2) : [])];
    const wide = renderShipTanks_room(segments, side, onEdges, Math.max(...beside));
    if (!free.length || !wide) continue;
    // The other way round when the asked one has no room for the shortest tank and that has more.
    const [long, other] = n.across ? [wide, link.faceHeight * FILL] : [link.faceHeight * FILL, wide];
    const across = long < n.least.length && other > long ? !n.across : n.across;
    const tanks = renderShipTanks_make({ onEdges, segments, radius, wide, tall: link.faceHeight }, { ...n, across });
    const half = Math.max(...tanks.map((tank) => renderShipTanks_reach(tank, across)).map(({ from, to }) => Math.max(-from, to)));
    return { onEdges, set: free[Math.min(free.length - 1, Math.floor(n.set * free.length))], across, tanks, half };
  }
  return null;
}

/** Room for tanks on a face or edge of a link of this side length, when the neighboring edges or faces have things `half` wide on each side of their middle (seen along their own direction); 0 = too little. */
export function renderShipTanks_room(segments: number, side: number, onEdges: boolean, half: number): number {
  const lean = Math.cos(Math.PI / segments);
  const room = FILL * (onEdges ? (side - 2 * half) * lean : side - (2 * half) / lean);
  return room < LEAST ? 0 : room;
}

export function renderShipTanks_make(place: RenderShipTanksPlace, n: RenderShipTanksNumbers): RenderShipTanksTank[] {
  // `row`: the way the tanks stand side by side; `along`: the way they are long.
  const [row, along] = n.across ? [place.tall * FILL, place.wide] : [place.wide, place.tall * FILL];
  let made = n.tanks.slice(0, Math.min(renderShipTanks_MAX, Math.max(1, Math.round(n.count)))).map((tank) => {
    const length = Math.min(along, Math.max(n.least.length, along * renderShipTanks_clamp(tank.length / 100, 0.1, 1)));
    return { tank, length, radius: Math.min(Math.max(n.least.radius, (place.radius * tank.radius) / 100), length * STOUT) };
  });
  const renderShipTanks_total = () => made.reduce((sum, m) => sum + 2 * m.radius, 0) + 2 * GAP * made.slice(1).reduce((sum, m) => sum + m.radius, 0);
  const renderShipTanks_shrink = () => Math.min(1, row / renderShipTanks_total());
  while (made.length > 1 && Math.min(...made.map((m) => m.radius)) * renderShipTanks_shrink() < Math.max(THIN, n.least.radius)) made = made.slice(0, -1);
  const shrink = renderShipTanks_shrink();
  const free = row - renderShipTanks_total() * shrink;
  const between = made.length > 1 ? (free * renderShipTanks_clamp(n.spread / 100, 0, 1)) / (made.length - 1) : 0;
  let at = -row / 2 + ((free - between * (made.length - 1)) * (renderShipTanks_clamp(n.offset / 100, -1, 1) + 1)) / 2;
  return made.map(({ tank, length, radius: asked }, i) => {
    const radius = asked * shrink;
    if (i > 0) at += between + 2 * GAP * radius;
    const middle = at + radius;
    at += 2 * radius;
    const slide = ((along - length) / 2) * renderShipTanks_clamp(tank.place / 100, -1, 1);
    const sides = Math.max(3, Math.round(tank.sides));
    const ends = renderShipTanks_ENDS[Math.round(renderShipTanks_clamp(tank.ends, 0, renderShipTanks_ENDS.length - 1))];
    // A flat side always looks outward, for the lights: an odd count has a corner toward the hull.
    const under = radius * (sides % 2 ? 1 : Math.cos(Math.PI / sides));
    const deep = under - Math.min(DEEPEST, (under * tank.sink) / 100);
    // Across an edge a tank rests on it by its middle.
    const [x, y] = n.across ? [place.onEdges ? 0 : slide, middle] : [middle, slide];
    return {
      x, y, ...renderShipTanks_rest(place, n.across ? 0 : x, radius, deep), radius, length, sides, ends,
      endLength: ends === 'flat' ? 0 : Math.min(length * END, radius * tank.endLength), lights: Math.max(renderShipTanks_FEWEST, Math.round(tank.lights)),
    };
  });
}

/** How far sideways and outward a tank reaches (x from … to, and z). */
export function renderShipTanks_reach(tank: RenderShipTanksTank, across: boolean): { from: number; to: number; out: number } {
  const half = across ? tank.length / 2 : tank.radius;
  return { from: tank.x - half, to: tank.x + half, out: tank.z + tank.radius };
}

/** The flat side's distance from the tank's axis. */
export function renderShipTanks_flat(tank: RenderShipTanksTank): number {
  return tank.radius * Math.cos(Math.PI / tank.sides);
}

/** A tank's lights: places along its axis from its middle, and their radius. */
export function renderShipTanks_lights(tank: RenderShipTanksTank, n: RenderShipTanksLights): { radius: number; at: number[] } {
  const body = tank.length - 2 * tank.endLength;
  // On a round tank a light bridges some narrow sides.
  const half = tank.radius * Math.min(0.5, 0.85 * Math.max(0.4, Math.sin(Math.PI / tank.sides)));
  const wide = 2 * (1 + n.gapRatio);
  const count = tank.lights;
  const radius = n.size * Math.min(half, (body * 0.95) / (2 + (count - 1) * wide));
  return { radius, at: Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * radius * wide) };
}

/** Where a tank `x` beside the middle lies on the hull, its axis `deep` over it. */
function renderShipTanks_rest(place: RenderShipTanksPlace, x: number, radius: number, deep: number): { z: number; tilt: number } {
  if (!place.onEdges) return { z: deep, tilt: 0 };
  const lean = Math.PI / place.segments;
  const beside = deep / Math.cos(lean) - Math.abs(x) * Math.tan(lean);
  if (Math.abs(x) >= radius) return { z: beside, tilt: Math.sign(x) * lean };
  return { z: Math.max(beside, Math.sqrt(Math.max(0, deep * deep - x * x))), tilt: 0 };
}

function renderShipTanks_clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}
