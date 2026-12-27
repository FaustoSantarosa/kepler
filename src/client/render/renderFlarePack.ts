// @file The backpack's lid: its top opens like a car's trunk, toward its back (the camera's side), for the flare to leave.
//
// The pack's halves (in the jetpack's model, or a backpack of its own) are cut in two at one height; the upper pieces
// turn about the pack's back edge. The cut is made once per shape, the first time one opens; closed, the model is whole again.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { renderModel_material, renderModel_smooth } from './renderModel';

/** Names of the pack's halves in the models. */
const HALVES = ['packFront', 'packBack', 'front', 'back'];
/** Where it is cut and hinged (the halves' own space: a box 0.4 high and 0.2 deep around its middle), and the inside's size. */
const CUT = 0.1;
const HINGE = -0.1;
const INSIDE: [number, number] = [0.28, 0.14];

interface RenderFlarePackLid {
  halves: { mesh: THREE.Mesh; whole: THREE.BufferGeometry; pivot: THREE.Group; top: THREE.Mesh }[];
  extras: THREE.Mesh[];
  open: number;
  wanted: boolean;
}

const lids = new Map<THREE.Object3D, RenderFlarePackLid>();
const cuts = new WeakMap<THREE.BufferGeometry, [THREE.BufferGeometry, THREE.BufferGeometry]>();
const mouth = new THREE.Vector3();

/** Whether this model has a pack to open. */
const renderFlarePack_halves = (pack: THREE.Object3D): THREE.Mesh[] => pack.children.filter((child) => HALVES.includes(child.name)) as THREE.Mesh[];

/** The middle of the pack's opening, in the world; null without one. */
export function renderFlarePack_mouth(pack: THREE.Object3D): THREE.Vector3 | null {
  const [half] = renderFlarePack_halves(pack);
  if (!half) return null;
  half.updateWorldMatrix(true, false);
  return half.localToWorld(mouth.set(0, CUT, 0));
}

/** Its lid should be open this frame. */
export function renderFlarePack_open(pack: THREE.Object3D): void {
  let lid = lids.get(pack);
  if (!lid) {
    const halves = renderFlarePack_halves(pack);
    if (halves.length === 0) return;
    lid = renderFlarePack_cut(halves);
    lids.set(pack, lid);
  }
  lid.wanted = true;
}

/** Each frame, after the calls above: lids turn; those no longer wanted close. */
export function renderFlarePack_step(dt: number, degrees: number, seconds: number): void {
  for (const [pack, lid] of lids) {
    lid.open = THREE.MathUtils.clamp(lid.open + ((lid.wanted ? 1 : -1) * dt) / Math.max(0.01, seconds), 0, 1);
    lid.wanted = false;
    if (lid.open === 0) {
      renderFlarePack_whole(lid);
      lids.delete(pack);
      continue;
    }
    const back = 1 - lid.open;
    const turn = 1 - 2.7 * back ** 3 + 1.7 * back ** 2; // goes a little too far, then rests
    for (const { mesh, pivot, top } of lid.halves) {
      pivot.rotation.x = -THREE.MathUtils.degToRad(degrees) * Math.max(0, turn);
      top.material = mesh.material; // a hit may have painted it
    }
  }
}

function renderFlarePack_cut(meshes: THREE.Mesh[]): RenderFlarePackLid {
  const lid: RenderFlarePackLid = { halves: [], extras: [], open: 0, wanted: true };
  for (const mesh of meshes) {
    const whole = mesh.geometry;
    let pieces = cuts.get(whole);
    if (!pieces) cuts.set(whole, (pieces = [renderFlarePack_piece(whole, -1), renderFlarePack_piece(whole, 1)]));
    const pivot = new THREE.Group();
    pivot.position.set(0, CUT, HINGE);
    const top = new THREE.Mesh(pieces[1], mesh.material);
    top.position.set(0, -CUT, -HINGE);
    top.castShadow = mesh.castShadow;
    top.receiveShadow = mesh.receiveShadow;
    pivot.add(top);
    mesh.geometry = pieces[0];
    mesh.add(pivot);
    lid.halves.push({ mesh, whole, pivot, top });
  }
  // The inside, still red from the flare: a plate over the opening and one under the lid.
  const inside = renderModel_material(0x1a0403, { emissive: 0x7a0c05 });
  const [first] = lid.halves;
  for (const [parent, y, side] of [[first.mesh, CUT + 0.002, -1], [first.top, CUT - 0.002, 1]] as const) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(...INSIDE).rotateX((side * Math.PI) / 2), inside);
    plate.position.y = y;
    parent.add(plate);
    lid.extras.push(plate);
  }
  return lid;
}

function renderFlarePack_whole(lid: RenderFlarePackLid): void {
  for (const plate of lid.extras) {
    plate.removeFromParent();
    plate.geometry.dispose();
  }
  for (const { mesh, whole, pivot } of lid.halves) {
    mesh.geometry = whole;
    pivot.removeFromParent();
  }
}

/** The part of a convex shape under (-1) or over (1) the cut. */
function renderFlarePack_piece(geometry: THREE.BufferGeometry, side: 1 | -1): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index ? index.count : at.count;
  const renderFlarePack_corner = (i: number) => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i) : i);
  const points: THREE.Vector3[] = [];
  for (let t = 0; t < count; t += 3) {
    const corners = [renderFlarePack_corner(t), renderFlarePack_corner(t + 1), renderFlarePack_corner(t + 2)];
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % 3];
      if ((a.y - CUT) * side >= 0) points.push(a);
      if ((a.y - CUT) * (b.y - CUT) < 0) points.push(a.clone().lerp(b, (CUT - a.y) / (b.y - a.y)));
    });
  }
  const piece = renderModel_smooth(new ConvexGeometry(points));
  piece.addGroup(0, piece.getIndex()?.count ?? piece.getAttribute('position').count, 0); // the halves' materials come as a list
  return piece;
}
