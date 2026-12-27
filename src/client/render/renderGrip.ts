// @file How a hand holds a thing: where on it (or beside it) the grab starts and which way the thing then points, always across the hand (90°), never along the arm.
//
// Worked out from the thing's drawn shape, so every generated kind has one. A thin long thing is held in the fist near
// its lower end and points forward; a longer one lies across the body between both hands; anything else is held by its
// side: the grab starts outside it, at the palm, and the whole thing is in front of the hand.
// The hand's frame (renderActor's anchors, on the palm): -Y along the arm to the fingers, +Z forward, +X left.
import * as THREE from 'three';

export interface RenderGrip {
  /** 'fist': through the hand; 'palm': before it; 'both': between the two hands. */
  way: 'fist' | 'palm' | 'both';
  /** The thing's turn in the hand's frame (both: in the body's). */
  turn: THREE.Quaternion;
  /** From the thing's origin to where the grab starts, already turned; in the thing's size (`palm`: may lie outside it). */
  start: THREE.Vector3;
  /** Half its width once turned: a wide thing goes a little outward, clear of the body. */
  half: number;
}

/** A thing this many times longer than it is thick, and no thicker than this (model units), fits in a fist. */
const STICK = { ratio: 2.2, thick: 0.3 };
/** From this length on it takes both hands. */
const LONG = 0.9;
/** Where along a stick the fist is, from its lower end. */
const HANDLE = 0.2;
/** How far a palm sinks into what it holds, and how far below the palm the thing may reach. */
const SINK = 0.03;
const BELOW = 0.22;
/** How far in front of the hands' line a long thing's middle is, clear of the body. */
const BEFORE = 0.13;
/** The middle of the glove from the palm's anchor (hand's frame). */
const FIST = new THREE.Vector3(0, 0.017, -0.068);
/** A thing wider than this (half) goes outward by half of what is over. */
const CLEAR = 0.15;

const FORWARD = new THREE.Vector3(0, 0, 1);
const ACROSS = new THREE.Vector3(1, 0, 0);
const grips = new WeakMap<THREE.Object3D, RenderGrip>();

/** The thing's grip, worked out once. */
export function renderGrip_of(object: THREE.Object3D): RenderGrip {
  let grip = grips.get(object);
  if (!grip) grips.set(object, (grip = renderGrip_make(renderGrip_box(object))));
  return grip;
}

export function renderGrip_make(box: THREE.Box3): RenderGrip {
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const [thin, long] = [size.toArray().sort((a, b) => a - b)[1], Math.max(size.x, size.y, size.z)];
  if (long < thin * STICK.ratio || thin > STICK.thick) {
    return { way: 'palm', turn: new THREE.Quaternion(), start: new THREE.Vector3(middle.x, Math.min(middle.y, box.min.y + BELOW), box.min.z + SINK), half: size.x / 2 };
  }
  const axis = new THREE.Vector3(...([size.x, size.y, size.z].map((s) => (s === long ? 1 : 0)) as [number, number, number]));
  const both = long >= LONG;
  const turn = new THREE.Quaternion().setFromUnitVectors(axis, both ? ACROSS : FORWARD);
  const start = both ? middle : middle.addScaledVector(axis, (HANDLE - 0.5) * long);
  return { way: both ? 'both' : 'fist', turn, start: start.applyQuaternion(turn), half: thin / 2 };
}

/** The thing's box in its own frame, glows left out. */
function renderGrip_box(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  const back = object.matrixWorld.clone().invert();
  const [box, point] = [new THREE.Box3(), new THREE.Vector3()];
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noBounds) return;
    const to = back.clone().multiply(mesh.matrixWorld);
    const corners = mesh.geometry.getAttribute('position');
    for (let i = 0; i < corners.count; i++) box.expandByPoint(point.fromBufferAttribute(corners, i).applyMatrix4(to));
  });
  return box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-0.1, 0, -0.1), new THREE.Vector3(0.1, 0.2, 0.1)) : box;
}

const at = new THREE.Vector3();
const turned = new THREE.Quaternion();
const other = new THREE.Vector3();

/** Puts a thing of world size `size` into a hand (`anchors`: the hands' palms, by slot 1 left, 2 right); `body`: the holder's body. */
export function renderGrip_place(object: THREE.Object3D, anchors: Record<number, THREE.Object3D>, slot: number, body: THREE.Object3D, size: THREE.Vector3): void {
  const { way, turn, start, half } = renderGrip_of(object);
  const hand = anchors[slot];
  hand.getWorldPosition(object.position);
  (way === 'both' ? body : hand).getWorldQuaternion(turned);
  at.copy(start).multiply(size).negate();
  if (way === 'fist') at.add(FIST);
  else if (way === 'palm') at.x += (slot === 1 ? 1 : -1) * Math.max(0, half * size.x - CLEAR) * 0.5;
  else {
    at.z += BEFORE;
    object.position.lerp(anchors[slot === 1 ? 2 : 1].getWorldPosition(other), 0.5);
  }
  object.position.add(at.applyQuaternion(turned));
  object.quaternion.copy(turned).multiply(turn);
}
