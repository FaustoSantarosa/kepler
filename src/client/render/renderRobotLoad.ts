// @file What a robot carries, drawn in its open storages: each thing in its own, heaped at the brim, smaller as a craft uses it up.
import * as THREE from 'three';

/** `store`: which storage, as the robot has them (-1: shared out); `place`: 0 the first thing in it, 1 the next…; `size`: 1 whole … 0 used up. */
export interface RenderRobotLoadThing {
  store: number;
  place: number;
  size: number;
}

/** A thing's width, times its storage's; how far it stands out of the brim (of its height); from the middle, when more than one. */
const WIDTH = 0.5;
const OUT = 0.45;
const ASIDE = 0.2;

const shells = new WeakMap<THREE.Object3D, THREE.Mesh[]>();
/** Each thing's own width and height as built. */
const sizes = new WeakMap<THREE.Object3D, THREE.Vector3>();
const box = new THREE.Box3();
const at = new THREE.Vector3();
const scale = new THREE.Vector3();

/** Puts a carried thing in its robot's storage (hidden: it has none). */
export function renderRobotLoad_place(object: THREE.Object3D, robot: THREE.Object3D, load: RenderRobotLoadThing): void {
  let open = shells.get(robot);
  if (!open) {
    open = [];
    robot.traverse((o) => void (o.name === 'shell' && open?.push(o as THREE.Mesh)));
    open.sort((a, b) => ((a.userData.store as number) ?? 0) - ((b.userData.store as number) ?? 0)); // as the game counts them
    shells.set(robot, open);
  }
  object.visible = open.length > 0 && load.size > 0.01;
  if (!object.visible) return;
  let own = sizes.get(object);
  if (!own) {
    const { position, quaternion } = object;
    const [was, turned] = [position.clone(), quaternion.clone()];
    position.set(0, 0, 0);
    quaternion.identity();
    object.scale.setScalar(1);
    object.updateMatrix();
    own = new THREE.Vector3();
    renderRobotLoad_box(object).getSize(own);
    position.copy(was);
    quaternion.copy(turned);
    sizes.set(object, own);
  }
  const shell = open[(load.store < 0 ? load.place : load.store) % open.length];
  const nth = load.store < 0 ? Math.floor(load.place / open.length) : load.place;
  if (!shell.geometry.boundingBox) shell.geometry.computeBoundingBox();
  const inside = shell.geometry.boundingBox as THREE.Box3;
  const wide = Math.min(inside.max.x - inside.min.x, inside.max.z - inside.min.z);
  const fit = (wide * WIDTH) / Math.max(own.x, own.z, 1e-6);
  const angle = nth * 2.4;
  const aside = nth === 0 ? 0 : wide * ASIDE;
  inside.getCenter(at);
  at.x += Math.cos(angle) * aside;
  at.z += Math.sin(angle) * aside;
  at.y = inside.max.y - own.y * fit * (1 - OUT) * load.size + Math.floor(nth / 4) * own.y * fit * 0.25;
  shell.updateWorldMatrix(true, false);
  shell.localToWorld(at);
  shell.getWorldQuaternion(object.quaternion);
  shell.getWorldScale(scale);
  if (object.parent) object.parent.worldToLocal(at);
  if (object.parent) object.quaternion.premultiply(object.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  object.position.copy(at);
  object.scale.setScalar(scale.x * fit * load.size);
}

/** The object's box in its own space (it stands at 0, unturned, whatever its parent). */
function renderRobotLoad_box(object: THREE.Object3D): THREE.Box3 {
  box.makeEmpty();
  object.updateWorldMatrix(true, true);
  const back = object.matrixWorld.clone().invert();
  const part = new THREE.Box3();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(part.copy(mesh.geometry.boundingBox as THREE.Box3).applyMatrix4(back.clone().multiply(mesh.matrixWorld)));
  });
  return box;
}
