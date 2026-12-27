// @file Draws a robot's arm (renderRobotArm) with its tip, a grabber or a laser, and moves it: reaching a point (its prisms stretch when it is too far), closing the fingers, firing (the glass lens red, with a halo). Decision 0041.
//
// The arm's own space: +z straight out of the part (away from its host), +y the side it bends away from. Prisms and
// fingers are built along their own +y. A prism turns about its ball's center but starts and ends on the balls' outside, so
// no corner sticks out of a ball as it turns; stretching keeps those ends there.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderHalo_create } from './renderHalo';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_smooth } from './renderModel';
import type { RenderRobotArmDesign, RenderRobotArmPrism, RenderRobotArmShape, RenderRobotArmTip } from './renderRobotArm';
import { renderRobotArm_tipLength } from './renderRobotArm';
import type { RenderRobotArmSolveAim } from './renderRobotArmSolve';
import { renderRobotArmSolve_aim, renderRobotArmSolve_reach, renderRobotArmSolve_rest } from './renderRobotArmSolve';
import { renderShipStack_build } from './renderShipStack';

const BALL_SIDES = 14;
/** The collars that tell an arm's level: over the forearm's widest (×, then part units), thickness, and from one to the next. */
const COLLAR = { wide: 1.15, over: 0.015, long: 0.02, apart: 0.042 };
/** The lens's glass: in the robot's one lights material (its color in the mesh), so a laser adds no material; red while firing. */
const GLASS = new THREE.Color(0x5f8fb0);
const FIRING = new THREE.Color(renderLightColors_MEANING.laser.color);

export interface RenderRobotArmMeshMaterials {
  prisms: THREE.Material;
  joints: THREE.Material;
  /** Unlit, colored by the mesh: the lens. */
  lights: THREE.Material;
}

/** How an arm stands now. `target`: the world point its wrist goes to (null: rest); `reach` 0..1 from rest to it. */
export interface RenderRobotArmMeshPose {
  target: THREE.Vector3 | null;
  reach: number;
  /** 0 open, 1 closed (grabber). */
  grip: number;
  /** Laser. */
  firing: boolean;
  /** Its tip points at `target` from a distance instead of its wrist going there (`reach` unused). */
  aim?: RenderRobotArmSolveAim;
}

interface RenderRobotArmMeshParts {
  design: RenderRobotArmDesign;
  /** Leaves its part downward: it rests folded forward and up, never under its shoulder. */
  hanging: boolean;
  tipKind: RenderRobotArmTip;
  root: THREE.Object3D;
  upper: THREE.Object3D;
  elbow: THREE.Object3D;
  fore: THREE.Object3D;
  tip: THREE.Object3D;
  /** Each turns about its own z, square to the arm and tangent to the ring the fingers stand on. */
  fingers: THREE.Object3D[];
  lens: THREE.Mesh | null;
  halo: THREE.Object3D | null;
}

export interface RenderRobotArmMeshFound extends RenderRobotArmMeshParts {
  object: THREE.Object3D;
}

/** Grip range, degrees: open leans the fingers out, closed in. */
export interface RenderRobotArmMeshGrip {
  open: number;
  close: number;
}

const ARMS = new WeakMap<THREE.Object3D, RenderRobotArmMeshParts>();

/** One arm, its shoulder on 0, leaving along `out` (the part's own space). Rests until renderRobotArmMesh_pose moves it. */
export function renderRobotArmMesh_build(d: RenderRobotArmDesign, tipKind: RenderRobotArmTip, out: THREE.Vector3, materials: RenderRobotArmMeshMaterials, haloScale: number): THREE.Group {
  const root = new THREE.Group();
  root.name = tipKind === 'laser' ? 'laser arm' : 'grabbing arm';
  root.userData.arm = true;
  const z = out.clone().normalize();
  // Bends away from the sky; out of a top or bottom it bends toward the part's front.
  const sky = Math.abs(z.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const hanging = z.y < -0.9;
  const y = sky.addScaledVector(z, -sky.dot(z)).normalize();
  root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));

  const shoulder = renderRobotArmMesh_ball(d.shoulder, materials.joints, 'shoulder');
  const upper = renderRobotArmMesh_prism(d.upper, materials.prisms, 'upper arm (stretches)', d.shoulder, d.elbow);
  const elbow = renderRobotArmMesh_ball(d.elbow, materials.joints, 'elbow');
  const fore = renderRobotArmMesh_prism(d.fore, materials.prisms, 'forearm (stretches)', d.elbow, tipKind === 'laser' ? 0 : d.grabber.wrist);
  const tip = new THREE.Group();
  tip.name = tipKind === 'laser' ? 'laser' : 'grabber';
  let lens: THREE.Mesh | null = null;
  let halo: THREE.Object3D | null = null;
  const fingers: THREE.Object3D[] = [];
  if (tipKind === 'laser') {
    const { base, lens: glass } = d.laser;
    const back = new THREE.Mesh(renderRobotArmMesh_shape(base), materials.joints);
    back.name = `base (${base.kind})`;
    lens = new THREE.Mesh(renderRobotArmMesh_tint(renderRobotArmMesh_shape(glass).translate(0, base.z, 0), GLASS), materials.lights);
    lens.userData.noShadowCast = true;
    lens.name = `lens (${glass.kind}, glass)`;
    const glow = new THREE.Object3D();
    glow.position.y = base.z + glass.z / 2;
    glow.add(renderHalo_create(renderLightColors_MEANING.laser.glow, (Math.max(glass.x, glass.y) / 2) * haloScale));
    glow.visible = false;
    halo = glow;
    tip.add(back, lens, glow);
  } else {
    const g = d.grabber;
    tip.add(renderRobotArmMesh_ball(g.wrist, materials.joints, 'wrist'));
    const { prisms, knuckle } = renderRobotArmMesh_finger(d);
    const ring = (g.ring * Math.PI) / 180;
    for (let i = 0; i < g.fingers; i++) {
      const around = (i * 2 * Math.PI) / g.fingers;
      // Its own x out from the arm's axis, y along it, z tangent to the ring: it turns about z.
      const finger = new THREE.Group();
      finger.name = `finger ${i + 1}`;
      finger.position.set(Math.sin(ring) * g.wrist * Math.cos(around), Math.cos(ring) * g.wrist, Math.sin(ring) * g.wrist * Math.sin(around));
      finger.rotation.y = -around;
      const turner = new THREE.Group();
      turner.name = 'grips';
      const body = new THREE.Mesh(prisms, materials.prisms);
      body.name = 'two prisms';
      const ball = new THREE.Mesh(knuckle.geometry, materials.joints);
      ball.position.copy(knuckle.at);
      ball.name = 'knuckle';
      turner.add(body, ball);
      finger.add(turner);
      fingers.push(turner);
      tip.add(finger);
    }
  }
  tip.add(renderRobotArmMesh_collars(d, tipKind === 'laser' ? 0 : d.grabber.wrist, materials.joints));
  root.add(shoulder, upper, elbow, fore, tip);
  ARMS.set(root, { design: d, hanging, tipKind, root, upper, elbow, fore, tip, fingers, lens, halo });
  renderRobotArmMesh_pose(root, { target: null, reach: 0, grip: 0, firing: false }, { open: 0, close: 0 });
  return root;
}

/** The arms of a built robot, found once. */
export function renderRobotArmMesh_find(robot: THREE.Object3D): RenderRobotArmMeshFound[] {
  const arms: RenderRobotArmMeshFound[] = [];
  robot.traverse((o) => {
    const arm = ARMS.get(o);
    if (arm) arms.push({ ...arm, object: o });
  });
  return arms;
}

/** Sets an arm as `pose` says: the wrist from rest toward the target, the fingers, the lens. */
export function renderRobotArmMesh_pose(object: THREE.Object3D, pose: RenderRobotArmMeshPose, grip: RenderRobotArmMeshGrip): void {
  const arm = ARMS.get(object);
  if (!arm) return;
  const { design: d, upper, elbow, fore, tip } = arm;
  let solved = renderRobotArmSolve_rest(d, arm.hanging);
  if (pose.target && (pose.aim || pose.reach > 0)) {
    object.updateWorldMatrix(true, false);
    const there = object.worldToLocal(pose.target.clone());
    solved = pose.aim ? renderRobotArmSolve_aim(d, arm.hanging, there, renderRobotArm_tipLength(d, arm.tipKind), pose.aim)
      : renderRobotArmSolve_reach(d, arm.hanging, solved.wrist.lerp(there, Math.min(1, pose.reach)));
  }
  const up = new THREE.Vector3(0, 1, 0);
  const foreWay = solved.wrist.clone().sub(solved.elbow).normalize();
  upper.quaternion.setFromUnitVectors(up, solved.elbow.clone().normalize());
  renderRobotArmMesh_stretch(upper, solved.elbow.length());
  elbow.position.copy(solved.elbow);
  fore.position.copy(solved.elbow);
  fore.quaternion.setFromUnitVectors(up, foreWay);
  renderRobotArmMesh_stretch(fore, solved.wrist.distanceTo(solved.elbow));
  tip.position.copy(solved.wrist);
  tip.quaternion.copy(fore.quaternion);
  const angle = THREE.MathUtils.degToRad(-grip.open + (grip.open + grip.close) * Math.min(1, Math.max(0, pose.grip)));
  for (const finger of arm.fingers) finger.rotation.z = angle;
  if (arm.lens && arm.lens.userData.firing !== pose.firing) {
    arm.lens.userData.firing = pose.firing;
    renderRobotArmMesh_tint(arm.lens.geometry, pose.firing ? FIRING : GLASS);
  }
  if (arm.halo) arm.halo.visible = pose.firing;
}

/** Where a grabbing arm's wrist must be for its fingers to close on a point on the ground: over it by the tip's length. */
export function renderRobotArmMesh_groundTarget(arm: RenderRobotArmMeshFound, ground: THREE.Vector3, partSize: number): THREE.Vector3 {
  return ground.clone().add(new THREE.Vector3(0, renderRobotArm_tipLength(arm.design, arm.tipKind) * partSize, 0));
}

/** Every corner of the geometry in one color (for the lights material). */
function renderRobotArmMesh_tint(geometry: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function renderRobotArmMesh_plain(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.clearGroups();
  return renderModel_smooth(geometry);
}

function renderRobotArmMesh_ball(radius: number, material: THREE.Material, name: string): THREE.Mesh {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, BALL_SIDES, BALL_SIDES / 2), material);
  ball.name = name;
  return ball;
}

/** A forearm's collars, one per level, side by side just before its tip (they move with the tip as the forearm stretches). */
function renderRobotArmMesh_collars(d: RenderRobotArmDesign, wrist: number, material: THREE.Material): THREE.Mesh {
  const radius = Math.max(d.fore.start, d.fore.end) * COLLAR.wide + COLLAR.over;
  const rings = Array.from({ length: d.level }, (_, i) => new THREE.CylinderGeometry(radius, radius, COLLAR.long, BALL_SIDES).translate(0, -wrist - (i + 0.75) * COLLAR.apart, 0));
  const mesh = new THREE.Mesh(mergeGeometries(rings), material);
  mesh.name = `collars (level ${d.level})`;
  return mesh;
}

/** Where a prism starts and ends: on its two balls' outside (radii `from` and `to`). */
interface RenderRobotArmMeshSpan {
  from: number;
  to: number;
  /** As built, before stretching. */
  long: number;
}

/** A prism is built at least this long: a flat one has no sides to stretch. */
const SHORTEST = 0.05;
const SPANS = new WeakMap<THREE.Object3D, RenderRobotArmMeshSpan>();

/**
 * A tapered prism up its +y, turning about 0 (its first ball's center): from that ball's outside to the next one's, `p.length`
 * up. The prism itself is the turner's one child.
 */
function renderRobotArmMesh_prism(p: RenderRobotArmPrism, material: THREE.Material, name: string, from: number, to: number): THREE.Group {
  const long = Math.max(SHORTEST, p.length - from - to);
  const renderRobotArmMesh_radius = (y: number) => p.start + (p.end - p.start) * Math.min(1, Math.max(0, y / p.length));
  const mesh = new THREE.Mesh(renderRobotArmMesh_plain(renderShipStack_build([{ y: 0, radius: renderRobotArmMesh_radius(from) }, { y: long, radius: renderRobotArmMesh_radius(from + long) }], p.segments, () => 0)), material);
  mesh.name = name;
  mesh.position.y = from;
  const turner = new THREE.Group();
  turner.name = `${name.split(' (')[0]} (turns about its ball)`;
  turner.add(mesh);
  SPANS.set(turner, { from, to, long });
  return turner;
}

/** The balls' centers `apart`: the prism between their outsides gets as long as that needs, its ends stay on them (hidden where they touch). */
function renderRobotArmMesh_stretch(turner: THREE.Object3D, apart: number): void {
  const span = SPANS.get(turner);
  const mesh = turner.children[0];
  if (!span || !mesh) return;
  const long = apart - span.from - span.to;
  mesh.visible = long > 1e-4;
  if (mesh.visible) mesh.scale.y = long / span.long;
}

/** A laser's shape from 0 up its +y, x and y across (y on the part's z). */
function renderRobotArmMesh_shape(s: RenderRobotArmShape): THREE.BufferGeometry {
  const g = s.kind === 'ellipsoid' ? new THREE.SphereGeometry(0.5, BALL_SIDES, BALL_SIDES / 2)
    : s.kind === 'pyramid' ? new THREE.ConeGeometry(0.5, 1, s.sides) : new THREE.CylinderGeometry(0.5, 0.5, 1, s.sides);
  return renderRobotArmMesh_plain(g.translate(0, 0.5, 0).scale(s.x, s.z, s.y));
}

/** One finger, shared by all of a grabber's: out along its +x by the tilt, then back in; and the ball at its middle ring. */
function renderRobotArmMesh_finger(d: RenderRobotArmDesign): { prisms: THREE.BufferGeometry; knuckle: { geometry: THREE.BufferGeometry; at: THREE.Vector3 } } {
  const g = d.grabber;
  const tilt = (g.tilt * Math.PI) / 180;
  const half = g.length / 2;
  const up = new THREE.Vector3(0, 1, 0);
  const renderRobotArmMesh_part = (from: number, to: number, lean: number, start: THREE.Vector3, long: number) => {
    const geometry = renderShipStack_build([{ y: 0, radius: from }, { y: long, radius: to }], g.segments, () => 0);
    const turn = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0));
    return geometry.applyMatrix4(new THREE.Matrix4().compose(start, turn, new THREE.Vector3(1, 1, 1)));
  };
  const knuckle = new THREE.Vector3(Math.sin(tilt) * half, Math.cos(tilt) * half, 0);
  // Both prisms stop on the knuckle's outside.
  const gap = Math.min(g.radius, half * 0.9);
  const lower = renderRobotArmMesh_part(g.radius * g.wristTaper, g.radius, tilt, new THREE.Vector3(), half - gap);
  const after = new THREE.Vector3(Math.sin(-tilt), Math.cos(-tilt), 0).multiplyScalar(gap).add(knuckle);
  const prisms = mergeGeometries([lower, renderRobotArmMesh_part(g.radius, g.radius * g.tipTaper, -tilt, after, half - gap)]);
  return { prisms: renderRobotArmMesh_plain(prisms), knuckle: { geometry: new THREE.SphereGeometry(g.radius, BALL_SIDES / 2, BALL_SIDES / 4), at: knuckle } };
}
