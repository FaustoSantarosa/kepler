// @file Space view helpers: name + distance labels on far bodies (HTML over the 3D view) and the ship's heading line.
//
// True-scale bodies are tiny from far away, so each gets a label the pilot can steer by. Plain data in.
import * as THREE from 'three';

export interface RenderMarkersBody {
  /** Center in world units (scene frame). */
  position: THREE.Vector3;
  radius: number;
  label: string;
}

let layer: HTMLElement | null = null;
const shown: HTMLElement[] = [];
const point = new THREE.Vector3();
let headingLine: THREE.Line | null = null;
/** Length of the heading line ahead of the ship (world units). */
const HEADING_LENGTH = 60;

export function renderMarkers_init(container: HTMLElement, scene: THREE.Scene): void {
  layer = document.createElement('div');
  layer.className = 'markers';
  container.append(layer);
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, HEADING_LENGTH, 0)]);
  headingLine = new THREE.Line(geometry, new THREE.LineDashedMaterial({ color: 0x7fd4ff, dashSize: 1.2, gapSize: 0.8, transparent: true, opacity: 0.7 }));
  headingLine.computeLineDistances();
  headingLine.visible = false;
  scene.add(headingLine);
}

/**
 * One label per body (name and distance from `from` to its surface); none when `bodies` is empty.
 * `ship` (world position and rotation, nose = local +Y) shows the heading line; null hides it.
 */
export function renderMarkers_update(
  bodies: readonly RenderMarkersBody[],
  from: THREE.Vector3,
  ship: { position: THREE.Vector3; quaternion: THREE.Quaternion } | null,
  camera: THREE.Camera,
  width: number,
  height: number,
): void {
  if (headingLine) {
    headingLine.visible = !!ship;
    if (ship) {
      headingLine.position.copy(ship.position);
      headingLine.quaternion.copy(ship.quaternion);
    }
  }
  if (!layer) return;
  let used = 0;
  // Nearest first; a label that would sit on a nearer one's is left out (a planet and its moons line up from afar).
  const placed: [number, number][] = [];
  const byDistance = [...bodies].sort((p, q) => from.distanceTo(p.position) - from.distanceTo(q.position));
  for (const body of byDistance) {
    point.copy(body.position).project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.05 || Math.abs(point.y) > 1.05) continue; // behind or off screen
    const x = ((point.x + 1) / 2) * width;
    const y = ((1 - point.y) / 2) * height;
    if (placed.some(([px, py]) => Math.abs(px - x) < 90 && Math.abs(py - y) < 28)) continue;
    placed.push([x, y]);
    let label = shown[used];
    if (!label) {
      label = document.createElement('div');
      label.className = 'marker';
      layer.append(label);
      shown.push(label);
    }
    used++;
    const distance = Math.max(0, Math.round(from.distanceTo(body.position) - body.radius));
    const text = `${body.label} · ${distance} u`;
    if (label.textContent !== text) label.textContent = text; // textContent: never HTML
    label.style.display = '';
    label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }
  for (let i = used; i < shown.length; i++) shown[i].style.display = 'none';
}
