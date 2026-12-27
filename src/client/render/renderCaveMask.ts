// @file Solid rock is black from the inside: where the camera's near plane cuts into the ground, a black mask covers what would show through.
//
// The surface (holes cut), the cave floors and the ceilings together close the planet's rock with no gap. Per pixel the
// stencil counts how often the view ray leaves rock minus how often it enters it, ignoring depth: 0 when the ray starts
// in open space (outside or in a cave), not 0 when it starts inside rock. Those pixels are painted last, over everything.
import * as THREE from 'three';
import { renderCave_rockTriangles } from './renderCave';

/** Drawn after everything see-through too. */
const LAST = 1000;
const ROCK_COLOR = 0x000000;

let mask: THREE.Group | null = null;

const NAME = 'caveMask';

/** The mask for a planet with caves (add it to the planet's group; renderCaveMask_use once that planet is entered). Radii per cell: the surface, cave floor and ceiling. */
export function renderCaveMask_build(directions: Float32Array, triangles: Uint32Array, kind: Uint8Array, surface: Float32Array, floor: Float32Array, ceiling: Float32Array): THREE.Group {
  const n = kind.length;
  const position = new Float32Array(n * 9);
  [surface, floor, ceiling].forEach((radii, s) => {
    for (let c = 0; c < n; c++) for (let k = 0; k < 3; k++) position[(s * n + c) * 3 + k] = directions[c * 3 + k] * radii[c];
  });
  const rock = renderCave_rockTriangles(triangles, kind);
  const index = [...rock.surface, ...rock.floor.map((v) => v + n), ...rock.ceiling.map((v) => v + 2 * n)];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(index);
  const group = new THREE.Group();
  group.name = NAME;
  group.visible = false;
  for (const [side, pass] of [[THREE.FrontSide, THREE.DecrementWrapStencilOp], [THREE.BackSide, THREE.IncrementWrapStencilOp]] as const) {
    const count = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      side, colorWrite: false, depthTest: false, depthWrite: false, transparent: true,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: pass, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp,
    }));
    count.renderOrder = LAST;
    group.add(count);
  }
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(ROCK_COLOR) } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }',
    transparent: true, depthTest: false, depthWrite: false,
    stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 0,
  }));
  paint.renderOrder = LAST + 1;
  group.add(paint);
  group.traverse((o) => {
    o.frustumCulled = false;
    o.raycast = () => {};
  });
  return group;
}

/** The entered planet's mask from now on (none without caves). */
export function renderCaveMask_use(planet: THREE.Object3D): void {
  mask = (planet.getObjectByName(NAME) as THREE.Group | undefined) ?? null;
}

/** Each frame: only drawn while the camera is in a cave or right over one (it costs two passes of the planet's shape). */
export function renderCaveMask_show(on: boolean): void {
  if (mask) mask.visible = on;
}
