// @file The thick white contour round the things J and K would act on, and for a moment a red one round whoever just hurt the player: one outer silhouette, hidden by whatever stands before it.
//
// After the frame is drawn, the marked things alone are drawn into a small mask (their whole shape,
// with its depth), and wherever the mask is near but not under a pixel, that pixel turns white (or red: a mask and a pass of its own). The contour is as thick on screen
// near or far, and touching things share one. It is as deep as the nearest bit of the thing it goes round, and is tested
// against the depth of the picture just drawn: what is nearer covers it (decision 0113). Costs nothing while nothing is marked.
import * as THREE from 'three';
import { renderBatches_posedPart, renderBatches_shape } from './renderBatches';
import type { RenderBiotaSkinPose } from './renderBiotaSkin';
import { renderBiotaSkin_room, renderBiotaSkin_write } from './renderBiotaSkin';
import { renderThings_shown } from './renderThings';

/** The contour's thickness, as a share of the picture's height. */
const THICK = 0.009;
/** How long the red one lasts (ms): the camera's throw and its coming back; and the two colors. */
const STRUCK_MS = 700;
const COLORS = { white: new THREE.Color(1, 1, 1), red: new THREE.Color(1, 0.08, 0.08) };
/** The mask's size against the picture's: the contour is soft enough for half. */
const MASK_SCALE = 0.5;
/** How much nearer than its thing the contour counts, as a share of the distance: else the ground at a thing's feet, seen from above, would cover its lower side. */
const LIFT = 0.04;

/** How much farther than its still shape a moving body may reach. */
const MOVES = 1.6;
/** How far under a thing's feet its shape still counts. */
const BURIED = 0.03;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
/** Two rings round the pixel: how much of the shape is within reach, and its nearest depth there (looked up a little farther in: the shape's edge may have none). */
const FRAGMENT = /* glsl */ `
  uniform sampler2D mask;
  uniform sampler2D depths;
  uniform vec2 range;
  uniform vec2 reach;
  uniform vec3 color;
  varying vec2 vUv;
  void main() {
    float inside = texture2D(mask, vUv).a;
    if (inside > 0.99) discard;
    float near = 0.0;
    float depth = 1.0;
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 0.2617994;
      vec2 way = vec2(cos(a), sin(a)) * reach;
      near = max(near, max(texture2D(mask, vUv + way).a, texture2D(mask, vUv + way * 0.5).a));
      depth = min(depth, min(texture2D(depths, vUv + way * 1.2).r, texture2D(depths, vUv + way * 0.6).r));
    }
    float alpha = near * (1.0 - inside);
    if (alpha < 0.01 || depth >= 1.0) discard;
    float away = range.x * range.y / (range.y - (range.y - range.x) * depth);
    away = max(range.x, away * ${(1 - LIFT).toFixed(3)});
    gl_FragDepth = range.y * (away - range.x) / (away * (range.y - range.x));
    gl_FragColor = vec4(color, alpha);
  }
`;

const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
const shapes = new THREE.Scene();
shapes.matrixWorldAutoUpdate = false;
/** Stand-ins for the marked things' meshes, reused. */
const stands: THREE.Mesh[] = [];
/** A moving species' shapes with room for one individual's motion. */
const posed = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
let used = 0;
let mask: THREE.WebGLRenderTarget | null = null;
let quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
let ready = false;
const size = new THREE.Vector2();
const clear = new THREE.Color();
const place = new THREE.Matrix4();

let struck = { by: 0, until: 0 };

/** This thing just hurt the player: red for a moment, over the white. */
export function renderContour_strike(by: number): void {
  struck = { by, until: performance.now() + STRUCK_MS };
}

/** Right after the frame was drawn (everything stands where it was drawn). `group`: what the things lie in. */
export function renderContour_draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, group: THREE.Object3D, marked: readonly number[]): void {
  const red = performance.now() < struck.until ? struck.by : 0;
  renderContour_pass(renderer, camera, group, marked.filter((id) => id !== red), COLORS.white);
  if (red) renderContour_pass(renderer, camera, group, [red], COLORS.red);
}

function renderContour_pass(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, group: THREE.Object3D, marked: readonly number[], color: THREE.Color): void {
  used = 0;
  const things = marked.map((id) => renderContour_add(id, group)).filter((thing) => thing !== null);
  if (!ready) things.push(renderContour_warm()); // the first frame, behind the loading screen: its programs are made ready
  if (used === 0) return;
  renderer.getDrawingBufferSize(size);
  const [width, height] = [Math.max(1, Math.round(size.x * MASK_SCALE)), Math.max(1, Math.round(size.y * MASK_SCALE))];
  mask ??= new THREE.WebGLRenderTarget(width, height, { samples: 4, depthTexture: new THREE.DepthTexture(width, height) });
  if (mask.width !== width || mask.height !== height) mask.setSize(width, height);
  quad ??= renderContour_quad();
  quad.material.uniforms.mask.value = mask.texture;
  quad.material.uniforms.depths.value = mask.depthTexture;
  quad.material.uniforms.range.value.set(camera.near, camera.far);
  quad.material.uniforms.color.value = color;
  quad.material.uniforms.reach.value.set((THICK * size.y) / size.x, THICK);

  const before = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.autoUpdate, planes: renderer.clippingPlanes };
  renderer.getClearColor(clear);
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  renderer.setRenderTarget(mask);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, false);
  for (const { from, to, ground } of things) {
    stands.forEach((stand, i) => (stand.visible = i >= from && i < to));
    renderer.clippingPlanes = [ground];
    renderer.render(shapes, camera);
  }
  renderer.clippingPlanes = before.planes;
  renderContour_around(renderer, camera);
  renderer.setRenderTarget(before.target);
  renderer.setClearColor(clear, before.alpha);
  renderer.render(quad, camera);
  renderer.setScissorTest(false);
  renderer.autoClear = before.autoClear;
  renderer.shadowMap.autoUpdate = before.shadows;
}

const ball = new THREE.Sphere();
const corner = new THREE.Vector3();

/** Only the part of the screen round the marked things is worked on (all of it when one reaches behind the camera). */
function renderContour_around(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
  let [left, right, low, high] = [1, -1, 1, -1];
  for (let i = 0; i < used; i++) {
    const { geometry, matrixWorld } = stands[i];
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    ball.copy(geometry.boundingSphere!).applyMatrix4(matrixWorld);
    const r = ball.radius * (geometry.hasAttribute('biotaBone') ? MOVES : 1);
    corner.copy(ball.center).applyMatrix4(camera.matrixWorldInverse);
    const depth = -corner.z - r;
    if (depth <= camera.near) return;
    const [x, y] = [camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]];
    // The ball's sides, each at whichever depth puts it farthest out.
    const far = depth + 2 * r;
    left = Math.min(left, ((corner.x - r) * x) / depth, ((corner.x - r) * x) / far);
    right = Math.max(right, ((corner.x + r) * x) / depth, ((corner.x + r) * x) / far);
    low = Math.min(low, ((corner.y - r) * y) / depth, ((corner.y - r) * y) / far);
    high = Math.max(high, ((corner.y + r) * y) / depth, ((corner.y + r) * y) / far);
  }
  renderer.getSize(size);
  const thick = THICK * size.y + 2;
  const from = [((left + 1) / 2) * size.x - thick, ((low + 1) / 2) * size.y - thick].map((v) => Math.max(0, Math.floor(v)));
  const to = [Math.min(size.x, ((right + 1) / 2) * size.x + thick), Math.min(size.y, ((high + 1) / 2) * size.y + thick)];
  renderer.setScissor(from[0], from[1], Math.max(0, Math.ceil(to[0] - from[0])), Math.max(0, Math.ceil(to[1] - from[1])));
  renderer.setScissorTest(true);
}

/** One marked thing: its stand-ins, and the ground at its feet: what is buried (a tree's roots) has no contour. */
interface RenderContourThing {
  from: number;
  to: number;
  ground: THREE.Plane;
}

/** A thing's meshes as they were drawn; see-through ones (glass, glows) only when it has no others. */
function renderContour_add(id: number, group: THREE.Object3D): RenderContourThing | null {
  const shown = renderThings_shown(id);
  if (!shown) return null;
  const from = used;
  const { object, typeKey, instanced } = shown;
  const list: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; material: THREE.Material; clear: boolean }[] = [];
  if (instanced) {
    const pose = object.userData.biotaPose as RenderBiotaSkinPose | undefined;
    for (const part of renderBatches_shape(typeKey)) {
      const moves = !!pose && !!part.customDepthMaterial && part.geometry.hasAttribute('biotaBone');
      list.push({
        geometry: moves ? renderContour_posed(part.geometry, pose) : part.geometry, material: moves ? part.customDepthMaterial! : white,
        matrix: new THREE.Matrix4().multiplyMatrices(place.multiplyMatrices(group.matrixWorld, object.matrix), part.matrix), clear: renderContour_clear(part.material),
      });
    }
  } else {
    object.traverseVisible((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (mesh.isMesh && !mesh.isInstancedMesh && !mesh.userData.noBounds && mesh.userData.outline !== null) list.push({ geometry: (mesh.userData.outline as THREE.BufferGeometry | undefined) ?? mesh.geometry, material: white, matrix: mesh.matrixWorld, clear: renderContour_clear(mesh.material) });
    });
  }
  const solid = list.some((one) => !one.clear);
  for (const { geometry, matrix, material, clear: glass } of list) if (!glass || !solid) renderContour_stand(geometry, matrix, material);
  if (instanced) place.multiplyMatrices(group.matrixWorld, object.matrix);
  else place.copy(object.matrixWorld);
  const up = new THREE.Vector3().setFromMatrixColumn(place, 1).normalize();
  const feet = new THREE.Vector3().setFromMatrixPosition(place).addScaledVector(up, -BURIED);
  return { from, to: used, ground: new THREE.Plane().setFromNormalAndCoplanarPoint(up, feet) };
}

const renderContour_clear = (material: THREE.Material | THREE.Material[]): boolean => (Array.isArray(material) ? material : [material]).every((one) => one.transparent);

function renderContour_stand(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, material: THREE.Material): void {
  let stand = stands[used];
  if (!stand) {
    stands.push((stand = new THREE.Mesh()));
    stand.matrixAutoUpdate = stand.matrixWorldAutoUpdate = stand.frustumCulled = false;
    shapes.add(stand);
  }
  stand.geometry = geometry;
  stand.material = material;
  stand.matrixWorld.copy(matrix);
  used++;
}

/** The same shape, bent as this individual is now. */
function renderContour_posed(shape: THREE.BufferGeometry, pose: RenderBiotaSkinPose): THREE.BufferGeometry {
  let own = posed.get(shape);
  if (!own) {
    own = new THREE.BufferGeometry().setIndex(shape.getIndex());
    for (const name of ['position', 'normal', 'biotaBone']) if (shape.hasAttribute(name)) own.setAttribute(name, shape.getAttribute(name));
    renderBiotaSkin_room([own], 1);
    posed.set(shape, own);
  }
  const { dirty } = pose;
  renderBiotaSkin_write(own, 0, pose);
  pose.dirty = dirty; // the batch still has to be told
  for (const name of ['biotaNow', 'biotaBefore', 'biotaSince']) own.getAttribute(name).needsUpdate = true;
  return own;
}

/** Adds something too small to see in each of the materials used. */
function renderContour_warm(): RenderContourThing {
  ready = true;
  const from = used;
  const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
  renderContour_stand(new THREE.PlaneGeometry(1, 1), nothing, white);
  const part = renderBatches_posedPart();
  if (part?.customDepthMaterial) renderContour_stand(renderContour_posed(part.geometry, { now: [0, 1, 0, 0], before: [0, 0, 0, 0], since: 0, dirty: false }), nothing, part.customDepthMaterial);
  return { from, to: used, ground: new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6) };
}

function renderContour_quad(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const made = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    uniforms: { mask: { value: null }, depths: { value: null }, range: { value: new THREE.Vector2() }, reach: { value: new THREE.Vector2() }, color: { value: COLORS.white } },
  }));
  made.frustumCulled = false;
  return made;
}
