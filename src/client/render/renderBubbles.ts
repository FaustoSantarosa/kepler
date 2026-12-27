// @file Text bubbles above things (NPC speech, the helper text over what a hand would act on, what things on the ground are made of, name tags): HTML labels placed over the 3D view each frame. Plain data in.
import * as THREE from 'three';

export interface RenderBubblesBubble {
  thingId: number;
  text: string;
  /** Small words over the text ("translation:"). */
  header?: string;
  /** A small helper label ("J Grab") instead of a speech bubble; drawn lower, can share a thing with speech. */
  hint?: boolean;
  /** A name tag, its text in this color (CSS); drawn above the head, under the thing's speech if it has any. */
  nameColor?: string;
  /** The tag's background instead of black (records: colored, white words). */
  back?: string;
  /** What a thing is made of: one box per material side by side, right on top of it (`text`: all of them). */
  parts?: readonly RenderBubblesPart[];
  /** Height above the thing's origin; default by kind (name tags of robots and ships: over their top). */
  height?: number;
}

export interface RenderBubblesPart {
  text: string;
  back: string;
  ink: string;
}

/** Height above the thing's origin of each kind of label; times the object's `userData.labels`, when it has one (robots). */
const HEIGHT = { speech: 1.5, hint: 1.0, name: 1.35, matter: 0.05 };
/** Two boxes of materials that would cover each other stand this far apart (CSS pixels). */
const APART = 3;
/** Speech over a thing with a name tag stands this much higher than the tag's foot (CSS pixels). */
const OVER_TAG = 28;
/** Speech stands on its tip (ui/speechBubble.css), whose point is under the middle. */
const SPEECH_AT = 'translate(-50%, calc(-100% - var(--speech-tip, 0px)))';
/** A tag whose thing is in the picture but whose place is above it stays this far under the top edge, clear of the HUD's curves (CSS pixels, its foot). */
const TOP = 88;
/** The ground hides a tag when the line of sight goes this deep into the planet (share of its radius left). */
const HORIZON = 0.97;
/** Speech over a thing with no name tag stands this much over its body's top (world units). */
const OVER_BODY = 0.15;
/** Speech keeps this far from the picture's edges (CSS pixels). */
const MARGIN = 24;
/** The tip stays this far from the box's corners (CSS pixels). */
const TIP_IN = 12;

/** What the camera needs to fit a speech in the picture. */
export interface RenderBubblesSpeech {
  /** How high over the speaker's origin it stands (world units). */
  over: number;
  /** Its size with the margin on both sides across, and from its foot to over its top (shares of the picture). */
  wide: number;
  tall: number;
}
/** The speech of whoever the player talks with, as last drawn. */
let talk: (RenderBubblesSpeech & { id: number }) | null = null;

/** The speech of whoever the player talks with; null while it says nothing. */
export const renderBubbles_speech = (id: number): RenderBubblesSpeech | null => (talk?.id === id ? talk : null);

let layer: HTMLElement | null = null;
/** Speech has a layer of its own, over the HUD (app/style.css). */
let speeches: HTMLElement | null = null;
const shown = new Map<string, HTMLElement>();
const point = new THREE.Vector3();
const foot = new THREE.Vector3();
const sight = new THREE.Line3();
const middle = new THREE.Vector3();

export function renderBubbles_init(container: HTMLElement): void {
  layer = document.createElement('div');
  layer.className = 'bubbles';
  container.append(layer);
  speeches = document.createElement('div');
  speeches.className = 'bubbles speeches';
  document.body.append(speeches);
}

/** Night: speech swaps its black and white, as the HUD does. */
export function renderBubbles_setNight(night: boolean): void {
  speeches?.classList.toggle('night', night);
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
  /** The planet at the frame's center that hides name tags beyond its horizon; 0 = none. */
  radius = 0,
  /** Whoever the player talks with: its speech is always shown, at the edge when it is out of the picture. */
  talkId = 0,
  /** How high a thing's body goes over its origin (world units). */
  topOf: (id: number) => number = () => 0,
): void {
  if (!layer || !speeches) return;
  talk = null;
  const keep = new Set<string>();
  const boxes: { x: number; y: number; wide: number; tall: number }[] = [];
  const tagged = new Set(bubbles.filter((bubble) => bubble.nameColor !== undefined).map((bubble) => bubble.thingId));
  for (const bubble of bubbles) {
    const object = objectOf(bubble.thingId);
    if (!object) continue;
    const kind = bubble.parts ? 'matter' : bubble.hint ? 'hint' : bubble.nameColor !== undefined ? 'name' : 'speech';
    const key = `${kind}${bubble.thingId}`;
    const overTag = kind === 'speech' && tagged.has(bubble.thingId);
    object.localToWorld(point.set(0, bubble.height ?? renderBubbles_height(object, overTag ? 'name' : kind, kind === 'hint' ? 0 : topOf(bubble.thingId)), 0));
    object.localToWorld(foot.set(0, 0, 0));
    if (!object.parent) for (const p of [point, foot]) p.applyMatrix4(frame.matrixWorld);
    if (kind === 'name' && radius > 0 && renderBubbles_isHidden(point, frame, camera, radius)) continue;
    const over = point.distanceTo(foot);
    const talking = kind === 'speech' && bubble.thingId === talkId;
    point.project(camera);
    foot.project(camera);
    if (kind === 'name' && foot.z < 1 && Math.abs(foot.x) < 1 && Math.abs(foot.y) < 1) point.y = Math.min(point.y, 1 - (2 * TOP) / height);
    const behind = point.z > 1;
    if (!talking && (behind || Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2)) continue; // behind or off screen
    keep.add(key);
    let label = shown.get(key);
    if (!label) {
      label = document.createElement('div');
      label.className = `bubble ${kind}`;
      (kind === 'speech' ? speeches : layer).append(label);
      shown.set(key, label);
    }
    if (bubble.parts) renderBubbles_matter(label, bubble.text, bubble.parts);
    else renderBubbles_write(label, bubble.header ?? '', bubble.text);
    if (kind === 'name' && label.dataset.back !== (bubble.back ?? '')) label.style.background = label.dataset.back = bubble.back ?? '';
    if (bubble.nameColor !== undefined && label.dataset.color !== bubble.nameColor) label.style.color = label.dataset.color = bubble.nameColor;
    let x = ((point.x + 1) / 2) * width;
    let y = ((1 - point.y) / 2) * height - (overTag ? OVER_TAG : 0);
    if (kind === 'speech') {
      const [wide, tall] = [label.offsetWidth, label.offsetHeight + (parseFloat(getComputedStyle(label, '::after').height) || 0)];
      if (talking) talk = { id: talkId, over, wide: (wide + 2 * MARGIN) / width, tall: (tall + MARGIN + (overTag ? OVER_TAG : 0)) / height };
      const inX = Math.max(MARGIN + wide / 2, Math.min(width - MARGIN - wide / 2, x));
      const most = Math.max(0, wide / 2 - TIP_IN);
      label.style.setProperty('--tip-shift', `${Math.max(-most, Math.min(most - TIP_IN, x - inX))}px`);
      label.style.visibility = behind ? 'hidden' : '';
      x = inX;
      y = Math.max(MARGIN + tall, Math.min(height - MARGIN, y));
    }
    if (kind === 'matter') y = renderBubbles_clear(boxes, x, y, Number(label.dataset.wide), Number(label.dataset.tall));
    label.style.transform = `translate(${x}px, ${y}px) ${kind === 'speech' ? SPEECH_AT : 'translate(-50%, -100%)'}`;
  }
  for (const [id, label] of shown) {
    if (keep.has(id)) continue;
    label.remove();
    shown.delete(id);
  }
}

/** Writes a label's words when they changed. Always as text: never HTML. */
function renderBubbles_write(label: HTMLElement, header: string, text: string): void {
  if (label.textContent === header + text && (label.dataset.header ?? '') === header) return;
  label.textContent = text;
  label.dataset.header = header;
  if (!header) return;
  const over = document.createElement('div');
  over.className = 'over';
  over.textContent = header;
  label.prepend(over);
}

/** One box per material, and the size of all together (measured only when they change). */
function renderBubbles_matter(label: HTMLElement, text: string, parts: readonly RenderBubblesPart[]): void {
  if (label.dataset.text === text) return;
  label.dataset.text = text;
  label.replaceChildren(...parts.map((part) => {
    const box = document.createElement('span');
    box.textContent = part.text;
    box.style.background = part.back;
    box.style.color = part.ink;
    return box;
  }));
  [label.dataset.wide, label.dataset.tall] = [`${label.offsetWidth}`, `${label.offsetHeight}`];
}

/** The foot of a box, raised over those already placed that it would cover. */
function renderBubbles_clear(boxes: { x: number; y: number; wide: number; tall: number }[], x: number, y: number, wide: number, tall: number): number {
  for (const other of [...boxes].sort((a, b) => b.y - a.y)) {
    if (Math.abs(other.x - x) < (other.wide + wide) / 2 + APART && y > other.y - other.tall - APART && y - tall < other.y + APART) y = other.y - other.tall - APART;
  }
  boxes.push({ x, y, wide, tall });
  return y;
}

/** Height of a label over the thing's origin. Speech stands on its body's top (`body`; robots have their own `labels`). A name tag stands over the top of what is generated in any size (`userData.tagTop`, renderBubbles_top). */
function renderBubbles_height(object: THREE.Object3D, kind: keyof typeof HEIGHT, body = 0): number {
  if (kind === 'matter') return body + HEIGHT.matter;
  if (body > 0 && kind === 'speech' && object.userData.labels === undefined) return body + OVER_BODY;
  const top = object.userData.tagTop as number | undefined;
  if (kind === 'name' && top === undefined && body > 0 && !object.userData.rig && object.userData.labels === undefined) return body + OVER_BODY; // aliens, records: over their body
  return kind === 'name' && top !== undefined ? top : HEIGHT[kind] * ((object.userData.labels as number | undefined) ?? 1);
}

/** Measures a model just built (still at the origin, upright) for its name tag. */
export function renderBubbles_top(object: THREE.Object3D): void {
  object.userData.tagTop = new THREE.Box3().setFromObject(object).max.y + 0.15;
}

/** Whether the planet stands between the camera and a point: both above its ground, or in a cave from the lower one's depth. */
function renderBubbles_isHidden(at: THREE.Vector3, frame: THREE.Object3D, camera: THREE.Camera, radius: number): boolean {
  frame.getWorldPosition(middle);
  sight.set(camera.position, at);
  const near = sight.closestPointToPoint(middle, true, new THREE.Vector3()).distanceTo(middle);
  return near < HORIZON * Math.min(radius, camera.position.distanceTo(middle), at.distanceTo(middle));
}
