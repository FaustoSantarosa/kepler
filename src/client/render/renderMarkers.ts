// @file Space view helpers: the warp's aim contours on every body (an SVG layer over the 3D view) and the ship's heading line.
//
// Each body gets a hexagon contour of one fixed size on screen (the warp's aim disc: the nose within a fixed angle of
// the body's center), only for pointing; no names or distances. The targeted body, when a warp would go, gets a
// slightly bigger contour with a second one inside, fully opaque; the others are 70% opaque. Plain data in.
import * as THREE from 'three';
import { renderCamera_SPACE_FOV } from './renderCamera';

export interface RenderMarkersBody {
  /** Center in world units (scene frame). */
  position: THREE.Vector3;
  /** The body's index in the solar system. */
  index: number;
  /** Its drawn radius (world units): the heading line stops where it meets it. */
  radius: number;
}

/** The warp's aim: tangent of the aim disc's angle, the targeted body's index (-1 none), whether J would warp there now. */
export interface RenderMarkersAim {
  tan: number;
  target: number;
  ready: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Contour opacity when no warp would go there, and the ready target's sizes (times the disc: outer, inner). */
const IDLE_OPACITY = 0.7;
const READY_OUTER = 1.25;
const READY_INNER = 0.8;
/** The disc's angle on screen is drawn at least this many pixels across (radius). */
const MIN_RADIUS = 10;

let svg: SVGSVGElement | null = null;
const shown: SVGPolygonElement[] = [];
const point = new THREE.Vector3();
let headingLine: THREE.Line | null = null;
/** Length of the heading line ahead of the ship (world units), unless it meets a body sooner. */
const HEADING_LENGTH = 60;
const nose = new THREE.Vector3();
const toBody = new THREE.Vector3();

export function renderMarkers_init(container: HTMLElement, scene: THREE.Scene): void {
  svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'markers');
  container.append(svg);
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, HEADING_LENGTH, 0)]);
  headingLine = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: 0x7fd4ff, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.7 }));
  headingLine.computeLineDistances();
  headingLine.visible = false;
  scene.add(headingLine);
}

/**
 * One hexagon contour per body on screen (none when `aim` is null, e.g. during a warp); `ship` (world position and
 * rotation, nose = local +Y) shows the heading line, null hides it.
 */
export function renderMarkers_update(
  bodies: readonly RenderMarkersBody[],
  aim: RenderMarkersAim | null,
  ship: { position: THREE.Vector3; quaternion: THREE.Quaternion } | null,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): void {
  if (headingLine) {
    headingLine.visible = !!ship;
    if (ship) {
      headingLine.position.copy(ship.position);
      headingLine.quaternion.copy(ship.quaternion);
      renderMarkers_setLength(headingLine, renderMarkers_reach(bodies, ship.position, nose.set(0, 1, 0).applyQuaternion(ship.quaternion)));
    }
  }
  if (!svg) return;
  let used = 0;
  // The aim disc's angle in pixels at the space view's own width: the same for every body, near or far, and the same
  // size on screen whatever the camera does (a warp narrowing the view, a take-off widening it).
  const radius = aim ? Math.max(MIN_RADIUS, (aim.tan / Math.tan(THREE.MathUtils.degToRad(renderCamera_SPACE_FOV) / 2)) * (height / 2)) : 0;
  for (const body of aim ? bodies : []) {
    point.copy(body.position).project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.1 || Math.abs(point.y) > 1.1) continue; // behind or off screen
    const x = ((point.x + 1) / 2) * width;
    const y = ((1 - point.y) / 2) * height;
    const ready = !!aim && aim.ready && aim.target === body.index;
    used = renderMarkers_hexagon(used, x, y, ready ? radius * READY_OUTER : radius, ready ? 1 : IDLE_OPACITY);
    if (ready) used = renderMarkers_hexagon(used, x, y, radius * READY_INNER, 1);
  }
  for (let i = used; i < shown.length; i++) shown[i].style.display = 'none';
}

/** How far the heading line goes: to the first body surface the nose's line meets, at most HEADING_LENGTH. */
function renderMarkers_reach(bodies: readonly RenderMarkersBody[], from: THREE.Vector3, dir: THREE.Vector3): number {
  let reach = HEADING_LENGTH;
  for (const body of bodies) {
    toBody.copy(body.position).sub(from);
    const along = toBody.dot(dir);
    const miss2 = toBody.lengthSq() - along * along;
    const r2 = body.radius * body.radius;
    if (miss2 > r2) continue;
    const hit = along - Math.sqrt(r2 - miss2); // the near side (negative: the ship is inside or past it)
    if (hit > 0 && hit < reach) reach = hit;
  }
  return reach;
}

/** Sets the dashed line's length (its far end), keeping the dashes the same size. */
function renderMarkers_setLength(line: THREE.Line, length: number): void {
  const positions = line.geometry.getAttribute('position') as THREE.BufferAttribute;
  if (Math.abs(positions.getY(1) - length) < 0.01) return;
  positions.setY(1, length);
  positions.needsUpdate = true;
  line.computeLineDistances();
  line.geometry.computeBoundingSphere();
}

/** Draws contour number `used` (made when missing), pointy top; returns the next number. */
function renderMarkers_hexagon(used: number, x: number, y: number, r: number, opacity: number): number {
  let hexagon = shown[used];
  if (!hexagon) {
    hexagon = document.createElementNS(SVG, 'polygon');
    hexagon.setAttribute('class', 'marker');
    svg?.append(hexagon);
    shown.push(hexagon);
  }
  const corners: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    corners.push(`${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`);
  }
  hexagon.setAttribute('points', corners.join(' '));
  hexagon.style.opacity = String(opacity);
  hexagon.style.display = '';
  return used + 1;
}
