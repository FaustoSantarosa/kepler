// @file A generated ship's plan: from its numbers to every part's final size and place, keeping the ship's rules (symmetry, matching rings, what fits). No 3D.
//
// Thrusters (cones under a plate), a column of links and a tip, stacked along +y (the ship's direction). A link's own
// numbers are offsets (-100 … 100) inside the column's variance, so changing a base value or a variance keeps the
// ship's character. Decision 0024.
import type { RenderShipConesLayout } from './renderShipCones';
import { renderShipCones_fit } from './renderShipCones';
import type { RenderShipFinsNumbers, RenderShipFinsWing } from './renderShipFins';
import { renderShipFins_count, renderShipFins_slope, renderShipFins_wings } from './renderShipFins';
import type { RenderShipManeuverDevice, RenderShipManeuverNumbers, RenderShipManeuverVector } from './renderShipManeuver';
import { renderShipManeuver_fit, renderShipManeuver_vectors } from './renderShipManeuver';
import type { RenderShipTanksLights, RenderShipTanksNumbers, RenderShipTanksRing } from './renderShipTanks';
import { renderShipTanks_ring } from './renderShipTanks';
import { renderShipTanksCount_fit } from './renderShipTanksCount';

const MIN_SEGMENTS = 3;
const MAX_SEGMENTS = 8;
/** Most maneuvering rings on one ship. */
const MAX_MANEUVER_RINGS = 3;
/** Solids of one maneuvering device: its base and its nozzle. */
const DEVICE_COMPONENTS = 2;
/** Most of the segment length a device may cover, so face fins always keep the rest. */
const DEVICE_SIDE = 0.6;
/** Most of a vertical face's height a device may fill: the reactor's light stands over one (renderShipReactor). */
const DEVICE_FACE = 0.55;

/** The five numbers every link has (the column's base, its variance, or one link's offsets). */
export interface RenderShipPlanColumn {
  radius: number;
  height: number;
  segments: number;
  chamferTop: number;
  chamferBottom: number;
}

export interface RenderShipPlanLinkNumbers {
  offsets: RenderShipPlanColumn;
  hasFins: boolean;
  /** Index in renderShipPlan_ringSets of the link's segments. */
  finSet: number;
  finsOnEdges: boolean;
  fin: RenderShipFinsNumbers;
  tanks: RenderShipTanksNumbers;
}

export interface RenderShipPlanNumbers {
  /** Most solids (cones, plate, links, tip, device parts, wings, tanks) before fins and then tanks stop being added. */
  maxComponents: number;
  /** Chance of oxygen tanks on a link, %. */
  tankChance: number;
  /** All its tanks' lights: how they are, and the fewest and most the whole ship has. */
  tankLights: RenderShipTanksLights;
  totalLights: readonly number[];
  coneTopRadius: number;
  /** Base radius / top radius. */
  coneBaseToTop: number;
  coneHeight: number;
  coneGap: number;
  plateHeight: number;
  plateDiameter: number;
  plateSegments: number;
  base: RenderShipPlanColumn;
  /** % of the base; for segments, how many more or fewer. */
  variance: RenderShipPlanColumn;
  links: RenderShipPlanLinkNumbers[];
  maneuverSystems: number;
  /** Index in renderShipPlan_mirroredSets. */
  maneuverLayout: number;
  maneuverOnEdges: boolean;
  /** 6 and 8 segments carry a device on every other place: which half (0 or 1). */
  maneuverShift: number;
  /** The device's object on the hull, and the one standing on it. */
  maneuverBase: RenderShipManeuverNumbers;
  maneuverNozzle: RenderShipManeuverNumbers;
  tipSegments: number;
  tipHeight: number;
  tipDiameter: number;
  /** % of the tip's height cut off its top (0 = whole). */
  tipTruncation: number;
}

/** Things standing around a link: at which angles, how far from the axis, at which height. */
export interface RenderShipPlanRing {
  onEdges: boolean;
  angles: number[];
  distance: number;
  y: number;
}

export interface RenderShipPlanFins extends RenderShipPlanRing {
  /** Which faces or edges, from 0. */
  set: number[];
  /** Of the one fin model of this ring, from the middle outward. */
  wings: RenderShipFinsWing[];
  /** How fast the hull falls away sideways from a fin's middle (0 on a face). */
  slope: number;
}

export type RenderShipPlanTanks = RenderShipPlanRing & RenderShipTanksRing;

export interface RenderShipPlanLink extends RenderShipPlanColumn {
  y: number;
  /** Height of the vertical part of its faces, between the chamfers. */
  faceHeight: number;
  maneuver: RenderShipPlanRing | null;
  fins: RenderShipPlanFins | null;
  /** It should have fins, but the ship reached its component limit. */
  finsOverLimit: boolean;
  tanks: RenderShipPlanTanks | null;
}

export interface RenderShipPlanShip {
  /** How many solids it is made of. */
  components: number;
  cones: RenderShipConesLayout & { topRadius: number; baseRadius: number; height: number };
  /** `width`: of a 2-segment plate (a rectangle as long as its diameter). */
  plate: { y: number; height: number; radius: number; segments: number; width: number };
  links: RenderShipPlanLink[];
  /** Links with a maneuvering system, from 0; they all share the first one's radius and segments. */
  maneuverLinks: number[];
  /** The one device of the whole ship, small enough for all its places. */
  device: RenderShipManeuverDevice;
  /** One per device, ring by ring from the bottom: for steering the ship later. */
  maneuverVectors: RenderShipManeuverVector[];
  tip: { y: number; radius: number; height: number; cut: number; segments: number };
}

/** Every symmetrical ring of 2 or more around `segments` places: 6 → three pairs, two triples, all six; a prime → all only. */
export function renderShipPlan_ringSets(segments: number): number[][] {
  const sets: number[][] = [];
  for (let count = 2; count <= segments; count++) {
    if (segments % count) continue;
    const step = segments / count;
    for (let first = 0; first < step; first++) sets.push(Array.from({ length: count }, (_, i) => first + i * step));
  }
  return sets;
}

/** How many maneuvering rings a column may have, 3 at most: an even column has no middle link, so it always gets 2. */
export function renderShipPlan_maneuverCount(links: number, asked: number): number {
  if (links % 2 === 0) return 2;
  return Math.min(links, MAX_MANEUVER_RINGS, Math.max(1, Math.round(asked)));
}

/** Which faces or edges carry a device: all of 3, 4, 5 and 7, every other one of 6 and 8. */
export function renderShipPlan_maneuverPlaces(segments: number, shift: number): number[] {
  const places = Array.from({ length: segments }, (_, i) => i);
  return renderShipPlan_maneuverHalved(segments) ? places.filter((i) => i % 2 === shift % 2) : places;
}

export function renderShipPlan_maneuverHalved(segments: number): boolean {
  return segments === 6 || segments === 8;
}

/** Every choice of `count` links mirrored about the column's middle (an odd count takes the middle link). */
export function renderShipPlan_mirroredSets(links: number, count: number): number[][] {
  let halves: number[][] = [[]];
  for (let k = 0; k < Math.floor(count / 2); k++) {
    halves = halves.flatMap((set) => {
      const from = set.length ? set[set.length - 1] + 1 : 0;
      return Array.from({ length: Math.max(0, Math.floor(links / 2) - from) }, (_, i) => [...set, from + i]);
    });
  }
  const middle = count % 2 ? [(links - 1) / 2] : [];
  return halves.map((set) => [...set, ...middle, ...set.map((i) => links - 1 - i).reverse()]);
}

export function renderShipPlan_make(n: RenderShipPlanNumbers): RenderShipPlanShip {
  // The widest end of a cone must fit the plate: too wide cones shrink until one does.
  const plateRadius = n.plateDiameter / 2;
  const room = n.plateSegments === 2 ? plateRadius : plateRadius * Math.cos(Math.PI / n.plateSegments);
  const widest = n.coneTopRadius * Math.max(1, n.coneBaseToTop);
  const shrink = Math.min(1, room / widest);
  const coneRadius = widest * shrink;
  const cones = {
    ...renderShipCones_fit(plateRadius, n.plateSegments, coneRadius, n.coneGap),
    topRadius: n.coneTopRadius * shrink, baseRadius: n.coneTopRadius * n.coneBaseToTop * shrink, height: n.coneHeight,
  };
  const plate = { y: n.coneHeight, height: n.plateHeight, radius: plateRadius, segments: n.plateSegments, width: 2 * coneRadius + n.coneGap };

  const count = renderShipPlan_maneuverCount(n.links.length, n.maneuverSystems);
  const maneuverLinks = renderShipPlan_choose(renderShipPlan_mirroredSets(n.links.length, count), n.maneuverLayout);
  let y = plate.y + plate.height;
  const links = n.links.map((link, i) => {
    const like = maneuverLinks.includes(i) ? n.links[maneuverLinks[0]] : link;
    const made = renderShipPlan_link(n, link.offsets, like.offsets, y);
    y += made.height;
    return made;
  });

  const first = links[maneuverLinks[0]];
  // On an edge a device covers more of the slanted faces than its width: it shrinks, so the faces keep room for fins.
  const lean = n.maneuverOnEdges ? Math.cos(Math.PI / first.segments) : 1;
  const lowestFace = Math.min(...maneuverLinks.map((i) => links[i].faceHeight));
  const device = renderShipManeuver_fit(n.maneuverBase, n.maneuverNozzle, renderShipPlan_side(first) * DEVICE_SIDE * lean, lowestFace * DEVICE_FACE);
  // The same places on every ring, so each device stands in line with its counterparts on the other rings.
  const places = renderShipPlan_maneuverPlaces(first.segments, n.maneuverShift);
  const maneuverVectors = maneuverLinks.flatMap((i) => {
    const ring = renderShipPlan_ring(links[i], places, n.maneuverOnEdges);
    links[i].maneuver = ring;
    return renderShipManeuver_vectors(i, ring, device);
  });
  // Only fins give way to the component limit: from the bottom up, whole rings, none after the first that is too much.
  let components = cones.spots.length + 1 + links.length + 1 + maneuverLinks.length * places.length * DEVICE_COMPONENTS;
  let full = false;
  links.forEach((link, i) => {
    const fins = renderShipPlan_fins(link, n.links[i], n.maneuverOnEdges, device.width);
    if (!fins) return;
    const added = fins.set.length * renderShipFins_count(fins.wings);
    full ||= components + added > n.maxComponents;
    link.finsOverLimit = full;
    if (full) return;
    link.fins = fins;
    components += added;
  });
  components = renderShipPlan_addTanks(n, links, device.width, components);

  return {
    components, cones, plate, links, maneuverLinks, device, maneuverVectors,
    tip: { y, radius: n.tipDiameter / 2, height: n.tipHeight, cut: Math.min(95, Math.max(0, n.tipTruncation)) / 100, segments: n.tipSegments },
  };
}

/** One link's sizes. `like`: whose radius and segments it takes (its own, or the first maneuvering link's). */
function renderShipPlan_link(n: RenderShipPlanNumbers, own: RenderShipPlanColumn, like: RenderShipPlanColumn, y: number): RenderShipPlanLink {
  const renderShipPlan_vary = (key: keyof RenderShipPlanColumn, offset: number) => n.base[key] * Math.max(0, 1 + (offset / 100) * (n.variance[key] / 100));
  const radius = Math.max(0.05, renderShipPlan_vary('radius', like.radius));
  const height = Math.max(0.05, renderShipPlan_vary('height', own.height));
  const segments = Math.min(MAX_SEGMENTS, Math.max(MIN_SEGMENTS, Math.round(n.base.segments + (like.segments / 100) * n.variance.segments)));
  // Chamfers cut at 45°: together they leave the vertical faces at least 40 % of the height, and never close the ends.
  const most = Math.min(height * 0.3, radius * Math.cos(Math.PI / segments) * 0.4);
  const chamferTop = Math.min(most, renderShipPlan_vary('chamferTop', own.chamferTop));
  const chamferBottom = Math.min(most, renderShipPlan_vary('chamferBottom', own.chamferBottom));
  return { y, radius, height, segments, chamferTop, chamferBottom, faceHeight: height - chamferTop - chamferBottom, maneuver: null, fins: null, finsOverLimit: false, tanks: null };
}

function renderShipPlan_ring(link: RenderShipPlanLink, places: number[], onEdges: boolean): RenderShipPlanRing {
  const turn = (2 * Math.PI) / link.segments;
  return {
    onEdges, angles: places.map((i) => (i + (onEdges ? 0.5 : 0)) * turn),
    distance: onEdges ? link.radius : link.radius * Math.cos(turn / 2),
    y: link.y + link.chamferBottom + link.faceHeight / 2,
  };
}

/** A link's fins; beside a maneuvering system they take the other places (edges if it is on the faces). */
function renderShipPlan_fins(link: RenderShipPlanLink, n: RenderShipPlanLinkNumbers, maneuverOnEdges: boolean, deviceWidth: number): RenderShipPlanFins | null {
  if (!n.hasFins) return null;
  const set = renderShipPlan_choose(renderShipPlan_ringSets(link.segments), n.finSet);
  const onEdges = link.maneuver ? !maneuverOnEdges : n.finsOnEdges;
  const place = { segments: link.segments, side: renderShipPlan_side(link), faceHeight: link.faceHeight, onEdges, maneuverWidth: link.maneuver ? deviceWidth : 0 };
  return { ...renderShipPlan_ring(link, set, onEdges), set, wings: renderShipFins_wings(place, n.fin), slope: renderShipFins_slope(place) };
}

/** Every ship has oxygen tanks: a first ring always, more by chance up to the component limit. They keep to what fins and devices leave; only a ship with no such place gives up one ring of fins. Returns the ship's solids. */
function renderShipPlan_addTanks(n: RenderShipPlanNumbers, links: RenderShipPlanLink[], deviceWidth: number, solids: number): number {
  let components = solids;
  const order = links.map((_, i) => i).sort((a, b) => n.links[a].tanks.roll - n.links[b].tanks.roll || a - b);
  let first = true;
  const renderShipPlan_add = (i: number) => {
    const made = renderShipTanks_ring(links[i], n.links[i].tanks, deviceWidth, renderShipPlan_side(links[i]), renderShipPlan_ringSets(links[i].segments));
    if (!made) return;
    const ring = { ...renderShipPlan_ring(links[i], made.set, made.onEdges), ...made };
    const added = ring.set.length * ring.tanks.length;
    if (!first && components + added > n.maxComponents) return;
    links[i].tanks = ring;
    components += added;
    first = false;
  };
  for (const i of order) if (first || n.links[i].tanks.roll < n.tankChance) renderShipPlan_add(i);
  for (const i of order) {
    const { fins } = links[i];
    if (!first || !fins) continue;
    links[i].fins = null;
    components -= fins.set.length * renderShipFins_count(fins.wings);
    renderShipPlan_add(i);
  }
  return components - renderShipTanksCount_fit(links, n.tankLights, n.totalLights);
}

/** Length of one side of a link's polygon. */
function renderShipPlan_side(link: RenderShipPlanLink): number {
  return 2 * link.radius * Math.sin(Math.PI / link.segments);
}

function renderShipPlan_choose(sets: number[][], index: number): number[] {
  return sets[Math.min(sets.length - 1, Math.max(0, Math.round(index)))];
}
