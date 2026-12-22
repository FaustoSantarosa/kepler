// @file Insect swarms near the viewer: specks of one to four flat faces dancing round each swarm's center, parting around the viewer.
//
// The centers come from the game (gameSwarms, the same for everyone); the dance is drawing only. One draw call.
import * as THREE from 'three';

export interface RenderSwarmsSwarm {
  /** Its middle, in the planet's frame (world units). */
  center: [number, number, number];
  /** How many insects, how far they spread, and how big each is (world units). */
  count: number;
  spread: number;
  size: number;
  hue: number;
  /** Flat faces per insect, 1..4. */
  faces: number;
  /** Awake by day, by night, or always: the others fade away. */
  hours: 'day' | 'night' | 'always';
}

const MOST = 480;
/** Swarms farther than this from the viewer are not drawn. */
const SIGHT = 16;
/** They keep this far from the viewer's body. */
const PART = 0.8;

let mesh: THREE.InstancedMesh | null = null;
let time = 0;
const work = new THREE.Matrix4();
const at = new THREE.Vector3();
const middle = new THREE.Vector3();
const away = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const spin = new THREE.Euler();
const color = new THREE.Color();

export function renderSwarms_init(parent: THREE.Object3D): void {
  mesh = new THREE.InstancedMesh(renderSwarms_wings(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), MOST);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.setColorAt(0, color); // makes the color buffer before the shader is built
  parent.add(mesh);
}

/** `viewer`: the followed thing in the planet's frame (none, or in a cave: nothing drawn). `daylight` 0 night … 1 day there. */
export function renderSwarms_update(swarms: readonly RenderSwarmsSwarm[], viewer: THREE.Vector3 | null, daylight: number, dt: number): void {
  if (!mesh) return;
  time += dt;
  let n = 0;
  for (const swarm of viewer ? swarms : []) {
    middle.fromArray(swarm.center);
    if (!viewer || middle.distanceTo(viewer) > SIGHT) continue;
    const awake = swarm.hours === 'always' ? 1 : swarm.hours === 'day' ? daylight : 1 - daylight;
    const shown = Math.min(MOST - n, Math.round(swarm.count * Math.min(1, awake * 2)));
    color.setHSL(swarm.hue / 360, 0.6, 0.45);
    // Fewer faces: a thinner insect (its unused wing pair folds to a line).
    size.set(swarm.size, swarm.size, swarm.size * (swarm.faces / 4));
    for (let i = 0; i < shown; i++) {
      const p = i * 2.399 + swarm.hue;
      const fast = 1.2 + ((i * 7) % 5) * 0.35;
      at.set(Math.sin(time * fast + p), Math.sin(time * fast * 1.3 + p * 1.7), Math.cos(time * fast * 0.8 + p * 2.3)).multiplyScalar(swarm.spread * (0.35 + 0.65 * ((i * 0.618) % 1)));
      at.add(middle);
      away.copy(at).sub(viewer);
      const d = away.length();
      if (d < PART && d > 1e-4) at.addScaledVector(away, (PART - d) / d);
      turn.setFromEuler(spin.set(time * 3 + p, p, Math.sin(time * 40 + p) * 0.5));
      mesh.setMatrixAt(n, work.compose(at, turn, size));
      mesh.setColorAt(n++, color);
    }
  }
  mesh.count = n;
  mesh.visible = n > 0;
  if (n === 0) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Two pairs of flat triangles, wings spread. */
function renderSwarms_wings(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const renderSwarms_wing = (x: number, z: number): number[] => [0, 0, 0, x, 0.35, z, x * 0.7, 0.1, z + 0.6];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...renderSwarms_wing(1, 0.2), ...renderSwarms_wing(-1, 0.2), ...renderSwarms_wing(0.8, -0.8), ...renderSwarms_wing(-0.8, -0.8)], 3));
  g.computeVertexNormals();
  return g;
}
