// @file What the renderer did each frame, for the ?log test flag (appLog): draw calls, triangles, uploads to the graphics card, its time now and then, and how far the camera moved. Costs nothing until renderLog_start.
import * as THREE from 'three';

export interface RenderLogFrame {
  calls: number;
  triangles: number;
  /** Buffers written, and how much (KB). */
  uploads: number;
  uploadKB: number;
  /** Things made this frame (buffers, textures, programs): the usual cause of a one-off freeze. */
  made: number;
  /** The camera's step since the last frame (world units / 1000) and turn (radians / 1000): uneven while the player moves evenly = jitter that is not a missed frame. */
  moved: number;
  turned: number;
  /** The graphics card's time for one recent frame (ms), when a measurement just came back; else null. */
  gpuMs: number | null;
}

/** One frame in this many has its GPU time measured. */
const GPU_EVERY = 30;
/** EXT_disjoint_timer_query_webgl2 */
const TIME_ELAPSED = 0x88bf;
const DISJOINT = 0x8fbb;

let renderer: THREE.WebGLRenderer | null = null;
let on = false;
let timers = false;
let query: WebGLQuery | null = null;
let asked = false;
let measuring = false;
let frames = 0;
let uploads = 0;
let uploadBytes = 0;
let made = 0;
const at = new THREE.Vector3();
const facing = new THREE.Quaternion();
const lastAt = new THREE.Vector3();
const lastFacing = new THREE.Quaternion();

/** Remembers the renderer (called at its creation). */
export function renderLog_attach(created: THREE.WebGLRenderer): THREE.WebGLRenderer {
  renderer = created;
  return created;
}

/** Starts counting. */
export function renderLog_start(): void {
  if (!renderer || on) return;
  on = true;
  renderer.info.autoReset = false; // several draws make one frame (shadows, glare): counted together
  const gl = renderer.getContext() as WebGL2RenderingContext;
  timers = !!gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const page = gl as unknown as Record<string, (...args: unknown[]) => unknown>;
  const renderLog_wrap = (name: string, count: (args: unknown[]) => void): void => {
    const real = page[name];
    page[name] = (...args) => {
      count(args);
      return real.apply(gl, args);
    };
  };
  renderLog_wrap('bufferSubData', ([, , data, , length]) => {
    uploads++;
    const array = data as Float32Array;
    uploadBytes += length ? (length as number) * (array.BYTES_PER_ELEMENT ?? 1) : array.byteLength;
  });
  renderLog_wrap('bufferData', ([, data]) => {
    made++;
    uploadBytes += typeof data === 'number' ? data : ((data as ArrayBufferView | null)?.byteLength ?? 0);
  });
  for (const name of ['linkProgram', 'texImage2D', 'texStorage2D']) renderLog_wrap(name, () => made++);
  const render = renderer.render.bind(renderer);
  const drawn = renderer;
  renderer.render = (scene, camera) => {
    if (drawn.getRenderTarget() === null && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      at.setFromMatrixPosition(camera.matrixWorld);
      facing.setFromRotationMatrix(camera.matrixWorld);
    }
    render(scene, camera);
  };
}

/** Around one frame's drawing: measures its GPU time now and then. */
export function renderLog_begin(): void {
  if (!on || !timers || asked || !renderer || frames % GPU_EVERY !== 0) return;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  query ??= gl.createQuery();
  if (!query) return;
  gl.beginQuery(TIME_ELAPSED, query);
  measuring = true;
}

export function renderLog_end(): void {
  if (!measuring || !renderer) return;
  (renderer.getContext() as WebGL2RenderingContext).endQuery(TIME_ELAPSED);
  measuring = false;
  asked = true;
}

/** This frame's counts, starting again for the next. */
export function renderLog_take(): RenderLogFrame {
  const info = renderer?.info;
  const frame: RenderLogFrame = {
    calls: info?.render.calls ?? 0, triangles: info?.render.triangles ?? 0, uploads, uploadKB: Math.round(uploadBytes / 1024), made,
    moved: Math.round(at.distanceTo(lastAt) * 1000), turned: Math.round(facing.angleTo(lastFacing) * 1000), gpuMs: renderLog_gpu(),
  };
  info?.reset();
  uploads = uploadBytes = made = 0;
  lastAt.copy(at);
  lastFacing.copy(facing);
  frames++;
  return frame;
}

function renderLog_gpu(): number | null {
  if (!asked || !query || !renderer) return null;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return null;
  asked = false;
  if (gl.getParameter(DISJOINT)) return null; // the card changed speed meanwhile: not a true number
  return gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
}

/** What is kept on the card, and the drawing size. */
export function renderLog_memory(): { geometries: number; textures: number; programs: number; width: number; height: number } {
  const info = renderer?.info;
  return {
    geometries: info?.memory.geometries ?? 0, textures: info?.memory.textures ?? 0, programs: info?.programs?.length ?? 0,
    width: renderer?.domElement.width ?? 0, height: renderer?.domElement.height ?? 0,
  };
}

/** The graphics card's name, as the browser tells it. */
export function renderLog_card(): string {
  const gl = renderer?.getContext();
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
}
