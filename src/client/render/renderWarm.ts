// @file Gets the graphics card ready before anything is seen: compiles every program in the background, then draws everything once out of sight.
//
// three.js compiles a material and uploads a geometry only when first drawn; a big shader (the liquid's) then stops the
// picture for over half a second. A program also depends on the lights shining, so everything is made ready with no chest
// lamp (day) and with each number of lit lamps the crew can have (night, caves). Drawn to the canvas, not to a render
// target: three.js compiles other programs for a target. One pixel is enough, and the next frame covers it.
import * as THREE from 'three';
import { renderActorBounce_shines } from './renderActorBounce';
import { renderQuality_mode, renderQuality_on } from './renderQuality';
import { renderSeeThrough_isOn, renderSeeThrough_use } from './renderSeeThrough';
import { renderShipDoorLight_shines } from './renderShipDoorLight';
import { renderStock_holder } from './renderStock';

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.Camera;
let placing = false;
const kept = new WeakSet<object>();
const shaders = new Set<string>();
/** Drawables drawn per pass, so the loading screen keeps moving. */
const PASS = 60;

/** Once, from renderWorld_create. */
export function renderWarm_start(...at: [THREE.WebGLRenderer, THREE.Scene, THREE.Camera]): void {
  [renderer, scene, camera] = at;
}

/** While on, renderWorld_draw places everything but draws nothing (so nothing compiles yet). */
export function renderWarm_setPlacing(on: boolean): void {
  placing = on;
}

export function renderWarm_isPlacing(): boolean {
  return placing;
}

/**
 * Compiles all programs of the scene and the stock with `lamps` astronauts' lamps lit. `pause` waits a frame (the work
 * is cut into pieces); `onReady` gets the share compiled so far. Shadow programs come with renderWarm_draw.
 */
export async function renderWarm_compile(lamps: number, pause: () => Promise<void>, onReady: (share: number) => void): Promise<void> {
  const holder = renderStock_holder();
  const pieces = [...scene.children, ...holder.children].filter((o) => o !== holder && !(o as THREE.Light).isLight);
  for (let i = 0; i < pieces.length; i += PASS) {
    renderWarm_lit(lamps, () => {
      const seeThrough = renderSeeThrough_isOn();
      // Auto may switch things in the way between see-through and plain during the flight: both made ready.
      for (const version of renderQuality_mode() === 'auto' ? [!seeThrough, seeThrough] : [seeThrough]) {
        renderSeeThrough_use(version);
        for (const piece of pieces.slice(i, i + PASS)) {
          renderer.compile(piece, camera, scene);
          renderWarm_otherSides(piece, (object) => renderer.compile(object, camera, scene));
        }
      }
    });
    await pause();
  }
  for (;;) {
    const programs = (renderer.info.programs ?? []) as unknown as { isReady: () => boolean }[];
    const ready = programs.filter((program) => program.isReady()).length;
    onReady(programs.length > 0 ? ready / programs.length : 1);
    if (ready === programs.length) return;
    await pause();
  }
}

/** Materials that turn to their other side while drawing (userData.bothSides: the air, seen from inside) need that program too. */
function renderWarm_otherSides(root: THREE.Object3D, work: (object: THREE.Object3D) => void): void {
  for (const object of renderWarm_drawables(root)) {
    const { material, onBeforeRender } = object as THREE.Mesh;
    if (Array.isArray(material) || !material.userData.bothSides) continue;
    const { side } = material;
    material.side = side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide;
    object.onBeforeRender = () => undefined; // it would turn it back
    work(object);
    object.onBeforeRender = onBeforeRender;
    material.side = side;
  }
}

/** Draws everything in the scene and the stock once with `lamps` lit, out of sight: geometry uploaded, shadow programs compiled. */
export async function renderWarm_draw(lamps: number, pause: () => Promise<void>, onDone: (share: number) => void): Promise<void> {
  const all = renderWarm_drawables(scene);
  for (let i = 0; i < all.length; i += PASS) {
    renderWarm_some(all.slice(i, i + PASS), lamps);
    onDone(Math.min(1, (i + PASS) / all.length));
    await pause();
  }
  renderWarm_otherSides(scene, (object) => renderWarm_some([object], lamps));
  renderWarm_keep();
}

/**
 * three.js drops a program, and a ShaderMaterial's shaders, with the last material using them, and suns, air and
 * lightning are made anew on every landing or take-off. So each program gets one use more, and one material per
 * shader is never freed.
 */
function renderWarm_keep(): void {
  for (const program of renderer.info.programs ?? []) {
    if (kept.has(program)) continue;
    kept.add(program);
    program.usedTimes++;
  }
  for (const object of renderWarm_drawables(scene)) {
    const { material } = object as THREE.Mesh;
    for (const one of Array.isArray(material) ? material : [material]) {
      const shader = one as THREE.ShaderMaterial;
      if (!shader.isShaderMaterial || shaders.has(shader.vertexShader + shader.fragmentShader)) continue;
      shaders.add(shader.vertexShader + shader.fragmentShader);
      shader.dispose = () => undefined;
    }
  }
}

/** The same at once for one object somewhere in the scene, during the flight. */
export function renderWarm_pass(root: THREE.Object3D, lamps: number): void {
  renderWarm_some(renderWarm_drawables(root), lamps);
}

function renderWarm_drawables(root: THREE.Object3D): THREE.Object3D[] {
  const list: THREE.Object3D[] = [];
  root.traverse((o) => {
    const kind = o as THREE.Mesh & THREE.Points & THREE.Line & THREE.Sprite;
    if (kind.isMesh || kind.isPoints || kind.isLine || kind.isSprite) list.push(o);
  });
  return list;
}

/** One draw of these objects only: all is shown, but the others are on no layer (hiding them would hide their children). */
function renderWarm_some(objects: readonly THREE.Object3D[], lamps: number): void {
  const chosen = new Set(objects);
  const undo: (() => void)[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) return;
    const { visible, frustumCulled } = o;
    const mask = o.layers.mask;
    undo.push(() => {
      [o.visible, o.frustumCulled] = [visible, frustumCulled];
      o.layers.mask = mask;
    });
    o.visible = true;
    o.frustumCulled = false;
    if (!chosen.has(o)) {
      if (o !== scene) o.layers.mask = 0;
      return;
    }
    const mesh = o as THREE.InstancedMesh;
    if (mesh.isInstancedMesh && mesh.count === 0) { // none now: one, so it is drawn
      mesh.count = 1;
      undo.push(() => (mesh.count = 0));
    }
    const geometry = mesh.geometry as unknown as THREE.InstancedBufferGeometry;
    if (geometry?.isInstancedBufferGeometry && geometry.instanceCount === 0) {
      geometry.instanceCount = 1;
      undo.push(() => (geometry.instanceCount = 0));
    }
  });
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, 1, 1);
  try {
    renderWarm_lit(lamps, () => renderer.render(scene, camera));
  } finally {
    renderer.setScissorTest(false);
    for (const back of undo.reverse()) back();
  }
}

/** Does `work` with the astronauts' own lamps off and `lamps` stand-ins lit, as many lights as the game would have. */
function renderWarm_lit(lamps: number, work: () => void): void {
  const own: [THREE.Light, boolean][] = [];
  scene.traverse((o) => {
    const light = o as THREE.SpotLight;
    if (light.isSpotLight) own.push([light, light.visible]);
    if ((o as THREE.Light).isLight && light.castShadow) light.shadow.needsUpdate = true; // at night it is redrawn only now and then
  });
  for (const [light] of own) light.visible = false;
  const stand: THREE.SpotLight[] = renderShipDoorLight_shines() ? [renderWarm_lamp(renderQuality_on('lampShadows'))] : [];
  for (let i = 0; i < lamps; i++) {
    stand.push(renderWarm_lamp(renderQuality_on('lampShadows')));
    if (renderActorBounce_shines()) stand.push(renderWarm_lamp(true));
  }
  if (stand.length > 0) scene.add(...stand);
  try {
    work();
  } finally {
    for (const light of stand) (light.removeFromParent(), light.dispose());
    for (const [light, visible] of own) light.visible = visible;
  }
}

function renderWarm_lamp(castShadow: boolean): THREE.SpotLight {
  const lamp = new THREE.SpotLight(0xffffff, 1, 8, 0.7, 0.8, 1.2);
  lamp.castShadow = castShadow;
  lamp.shadow.mapSize.set(16, 16);
  return lamp;
}
