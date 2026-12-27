// @file The look of a thing being crafted by a laser: cut off flat above the laser's height, glowing red below it (hottest at the cut), then blending to its own colors.
//
// Its materials are swapped for copies while it is made and put back after, so nothing that shares them changes. The copies
// keep the original's own shader changes (see-through) and add theirs; its shadow is cut at the same height. Every copy is
// the same shader for the same kind of material: renderRobotCraft keeps a hidden sample, so they are compiled behind the
// loading screen (renderWarm).
import * as THREE from 'three';

export interface RenderCraftGlow {
  object: THREE.Object3D;
  /** The object's frame (its base at 0, +y up): set it each frame with renderCraftGlow_follow. */
  frame: { value: THREE.Matrix4 };
  /** Nothing is drawn above this height (the object's own space). */
  cut: { value: number };
  /** 1 red hot … 0 its own colors. */
  glow: { value: number };
  undo: (() => void)[];
}

/** Linear light: the glow far below the cut, and at it. */
const RED = 'vec3(1.0, 0.045, 0.012)';
const HOT = 'vec3(2.2, 0.2, 0.035)';
/** The hot edge's depth, per world unit. */
const EDGE = 40;

/** Starts with everything cut off (`low`: under its base). */
export function renderCraftGlow_start(object: THREE.Object3D, low: number): RenderCraftGlow {
  const glow: RenderCraftGlow = { object, frame: { value: new THREE.Matrix4() }, cut: { value: low }, glow: { value: 1 }, undo: [] };
  const copies = new Map<THREE.Material, THREE.Material>();
  const depth = new THREE.MeshDepthMaterial(); // as three.js's own shadow depth material
  renderCraftGlow_patch(depth, null, glow, false);
  object.traverse((o) => {
    if ((o as THREE.Sprite).isSprite) {
      const { visible } = o;
      o.visible = false; // halos come back with its own colors
      glow.undo.push(() => (o.visible = visible));
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const renderCraftGlow_copy = (own: THREE.Material): THREE.Material => {
      let copy = copies.get(own);
      if (!copy) {
        copy = own.clone();
        copy.side = THREE.DoubleSide; // open at the cut: its inside shows, burning
        renderCraftGlow_patch(copy, own, glow, true);
        copies.set(own, copy);
      }
      return copy;
    };
    const { material, customDepthMaterial } = mesh;
    mesh.material = Array.isArray(material) ? material.map(renderCraftGlow_copy) : renderCraftGlow_copy(material);
    mesh.customDepthMaterial = depth;
    glow.undo.push(() => {
      mesh.material = material;
      mesh.customDepthMaterial = customDepthMaterial;
    });
  });
  glow.undo.push(() => {
    for (const copy of [...copies.values(), depth]) copy.dispose();
  });
  return glow;
}

/** Each frame, once the object stands where it is drawn. */
export function renderCraftGlow_follow(glow: RenderCraftGlow): void {
  glow.object.updateWorldMatrix(true, false);
  glow.frame.value.copy(glow.object.matrixWorld).invert();
}

/** Its own materials and halos back. */
export function renderCraftGlow_end(glow: RenderCraftGlow): void {
  for (const back of glow.undo) back();
  glow.undo.length = 0;
}

/** Adds the cut (and the glow) to a material's shader, after `own`'s changes. */
function renderCraftGlow_patch(material: THREE.Material, own: THREE.Material | null, glow: RenderCraftGlow, lit: boolean): void {
  material.onBeforeCompile = (shader, renderer) => {
    own?.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, { craftFrame: glow.frame, craftCut: glow.cut, craftGlow: glow.glow });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 craftFrame;\nvarying float vCraft;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCraft = (craftFrame * modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float craftCut;\nuniform float craftGlow;\nvarying float vCraft;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vCraft > craftCut) discard;');
    if (!lit) return;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
{
  float craftEdge = exp(-max(craftCut - vCraft, 0.0) * ${EDGE.toFixed(1)});
  vec3 craftLight = mix(${RED} * (0.55 + 0.45 * dot(outgoingLight, vec3(0.6))) + outgoingLight * vec3(0.35, 0.05, 0.02), ${HOT}, craftEdge);
  if (!gl_FrontFacing) craftLight = mix(${RED}, ${HOT}, 0.45 + 0.55 * craftEdge);
  outgoingLight = mix(outgoingLight, craftLight, craftGlow);
}
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${own?.customProgramCacheKey() ?? 'depth'}|craftGlow`;
}
