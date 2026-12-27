// @file Halos: the one soft glow for everything that glows: a camera-facing sprite around lights (disc lights, the chest lamp's disc), and the same fade in shaders (liquid foam).
//
// One look for all halos, from renderHalo.config.json (tuned in the materials lab): how far a halo spreads (times
// the glowing thing's radius), how bright its middle is, and the shape of its fade (1 at the middle → `middle` at
// `middleAt` of the way out → 0 at the rim). The sprite's texture and the GLSL (renderHalo_GLSL) draw the same curve.
import * as THREE from 'three';
import config from './renderHalo.config.json';
import { renderSeeThrough_add } from './renderSeeThrough';

export interface RenderHaloLook {
  /** Halo radius, times the glowing thing's radius. */
  spread: number;
  /** Added light at the middle (0 none … 1 the glow's full color; sprites stop at 1). */
  strength: number;
  /** Brightness of the fade at `middleAt` (0…1 of the way out). */
  middle: number;
  middleAt: number;
  /** For glowing surfaces (liquid foam), which have no radius: the size that stands for one, in depth units. */
  surfaceSize: number;
}

/** The halo look now (the materials lab may change it live). */
export const renderHalo_LOOK: RenderHaloLook = { ...(config as RenderHaloLook) };

/** For shaders with halos: merge into their uniforms (same objects, so renderHalo_setLook reaches them all). */
export const renderHalo_uniforms = {
  uHaloSpread: { value: renderHalo_LOOK.spread },
  uHaloStrength: { value: renderHalo_LOOK.strength },
  uHaloMiddle: { value: renderHalo_LOOK.middle },
  uHaloMiddleAt: { value: renderHalo_LOOK.middleAt },
  uHaloSurfaceSize: { value: renderHalo_LOOK.surfaceSize },
};

/**
 * GLSL: renderHalo_glow(r) = added light at r radii of the glowing thing from its middle (r = 1 at its edge), the same
 * as a sprite halo: its texture's alpha (linear, as the fade is drawn) times its strength.
 */
export const renderHalo_GLSL = /* glsl */ `
uniform float uHaloSpread;
uniform float uHaloStrength;
uniform float uHaloMiddle;
uniform float uHaloMiddleAt;
uniform float uHaloSurfaceSize;
float renderHalo_glow(float r) {
  float x = clamp(r / max(uHaloSpread, 0.01), 0.0, 1.0);
  float m = clamp(uHaloMiddleAt, 0.01, 0.99);
  float fade = x < m ? mix(1.0, uHaloMiddle, x / m) : mix(uHaloMiddle, 0.0, (x - m) / (1.0 - m));
  return max(fade, 0.0) * uHaloStrength;
}
`;

/** Where three.js's sprite shader takes the see-through pieces (a halo goes with the thing it sits on). */
const SPRITE_MARKS = {
  vertexHead: '#include <common>', vertexEnd: 'gl_Position = projectionMatrix * mvPosition;', place: 'mvPosition.xyz', fragmentHead: '#include <common>', fragmentStart: '#include <clipping_planes_fragment>',
};

let canvas: HTMLCanvasElement | null = null;
let texture: THREE.CanvasTexture | null = null;
const materials = new Map<number, THREE.SpriteMaterial>();

/** A halo for a light of this color and radius, to add as the light's child (it sits just in front of its face, +z). */
export function renderHalo_create(color: THREE.ColorRepresentation, radius: number): THREE.Sprite {
  const key = new THREE.Color(color).getHex();
  let material = materials.get(key);
  if (!material) {
    material = renderSeeThrough_add(new THREE.SpriteMaterial({
      map: renderHalo_texture(), color: key, opacity: Math.min(1, renderHalo_LOOK.strength), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), SPRITE_MARKS);
    materials.set(key, material);
  }
  const halo = new THREE.Sprite(material);
  halo.name = 'halo';
  halo.scale.setScalar(radius * renderHalo_LOOK.spread * 2);
  halo.position.z = radius * 0.3;
  halo.raycast = () => {}; // never picked or hovered
  halo.userData.noBounds = true;
  halo.userData.haloRadius = radius;
  return halo;
}

/** A new halo look: shaders and sprite materials at once; sprites under `root` are resized (others when next made). */
export function renderHalo_setLook(look: RenderHaloLook, root?: THREE.Object3D): void {
  Object.assign(renderHalo_LOOK, look);
  renderHalo_uniforms.uHaloSpread.value = look.spread;
  renderHalo_uniforms.uHaloStrength.value = look.strength;
  renderHalo_uniforms.uHaloMiddle.value = look.middle;
  renderHalo_uniforms.uHaloMiddleAt.value = look.middleAt;
  renderHalo_uniforms.uHaloSurfaceSize.value = look.surfaceSize;
  for (const material of materials.values()) material.opacity = Math.min(1, look.strength);
  if (texture) renderHalo_draw();
  root?.traverse((o) => {
    if (o.userData.haloRadius) o.scale.setScalar((o.userData.haloRadius as number) * look.spread * 2);
  });
}

/** A white dot fading to nothing at its rim (shared by every halo; lightning makes its own sprites with it). */
export function renderHalo_texture(): THREE.Texture {
  if (texture) return texture;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  renderHalo_draw();
  return texture;
}

function renderHalo_draw(): void {
  if (!canvas || !texture) return;
  const size = canvas.width;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const m = Math.min(0.99, Math.max(0.01, renderHalo_LOOK.middleAt));
  const fade = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(m, `rgba(255,255,255,${Math.min(1, Math.max(0, renderHalo_LOOK.middle))})`);
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.clearRect(0, 0, size, size);
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  texture.needsUpdate = true;
}
