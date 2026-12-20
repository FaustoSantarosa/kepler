// @file Text bubbles above things (NPC speech, the helper text over what a hand would act on): HTML labels placed over the 3D view each frame. Plain data in.
import * as THREE from 'three';

export interface RenderBubblesBubble {
  thingId: number;
  text: string;
  /** A small helper label ("J Grab") instead of a speech bubble; drawn lower, can share a thing with speech. */
  hint?: boolean;
}

let layer: HTMLElement | null = null;
const shown = new Map<number, HTMLElement>();
const point = new THREE.Vector3();

export function renderBubbles_init(container: HTMLElement): void {
  layer = document.createElement('div');
  layer.className = 'bubbles';
  container.append(layer);
}

/** Places one label per bubble above its thing's object (found by `objectOf`); hides the rest. */
export function renderBubbles_update(
  bubbles: readonly RenderBubblesBubble[],
  objectOf: (id: number) => THREE.Object3D | undefined,
  /** What placeholder objects with no parent (instanced things) are placed in. */
  frame: THREE.Object3D,
  camera: THREE.Camera,
  width: number,
  height: number,
): void {
  if (!layer) return;
  const keep = new Set<number>();
  for (const bubble of bubbles) {
    const object = objectOf(bubble.thingId);
    if (!object) continue;
    const key = bubble.hint ? -bubble.thingId : bubble.thingId;
    object.localToWorld(point.set(0, bubble.hint ? 1.0 : 1.5, 0));
    if (!object.parent) point.applyMatrix4(frame.matrixWorld);
    point.project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2) continue; // behind or off screen
    keep.add(key);
    let label = shown.get(key);
    if (!label) {
      label = document.createElement('div');
      label.className = bubble.hint ? 'bubble hint' : 'bubble';
      layer.append(label);
      shown.set(key, label);
    }
    if (label.textContent !== bubble.text) label.textContent = bubble.text; // textContent: never HTML
    label.style.transform = `translate(${((point.x + 1) / 2) * width}px, ${((1 - point.y) / 2) * height}px) translate(-50%, -100%)`;
  }
  for (const [id, label] of shown) {
    if (keep.has(id)) continue;
    label.remove();
    shown.delete(id);
  }
}
