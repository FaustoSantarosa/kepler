// @file Text bubbles above things (NPC speech, the helper text over what a hand would act on, crew names seen through the helmet): HTML labels placed over the 3D view each frame. Plain data in.
import * as THREE from 'three';
import { renderActor_hue } from './renderActor';

export interface RenderBubblesBubble {
  thingId: number;
  text: string;
  /** A small helper label ("J Grab") instead of a speech bubble; drawn lower, can share a thing with speech. */
  hint?: boolean;
  /** A crew member's name tag in their suit color (player id picks the hue); drawn above the head, can share a thing with speech. */
  namePlayerId?: string;
}

/** Height above the thing's origin of each kind of label. */
const HEIGHT = { speech: 1.5, hint: 1.0, name: 1.62 };

let layer: HTMLElement | null = null;
const shown = new Map<string, HTMLElement>();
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
  const keep = new Set<string>();
  for (const bubble of bubbles) {
    const object = objectOf(bubble.thingId);
    if (!object) continue;
    const kind = bubble.hint ? 'hint' : bubble.namePlayerId !== undefined ? 'name' : 'speech';
    const key = `${kind}${bubble.thingId}`;
    object.localToWorld(point.set(0, HEIGHT[kind], 0));
    if (!object.parent) point.applyMatrix4(frame.matrixWorld);
    point.project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2) continue; // behind or off screen
    keep.add(key);
    let label = shown.get(key);
    if (!label) {
      label = document.createElement('div');
      label.className = kind === 'speech' ? 'bubble' : `bubble ${kind}`;
      if (kind === 'name') label.style.color = `hsl(${Math.round(renderActor_hue(bubble.namePlayerId ?? '', 0) * 360)}, 85%, 72%)`;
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
