// @file Halos: a soft glow around lights (disc lights, the chest lamp's disc), a camera-facing sprite with a radial fade, added light.
import * as THREE from 'three';

/** How wide the halo is, times the light's radius, and how bright its middle is. */
const SPREAD = 3.2;
const STRENGTH = 0.55;

let texture: THREE.Texture | null = null;
const materials = new Map<number, THREE.SpriteMaterial>();

/** A halo for a light of this color and radius, to add as the light's child (it sits just in front of its face, +z). */
export function renderHalo_create(color: THREE.ColorRepresentation, radius: number): THREE.Sprite {
  const key = new THREE.Color(color).getHex();
  let material = materials.get(key);
  if (!material) {
    material = new THREE.SpriteMaterial({
      map: renderHalo_texture(), color: key, opacity: STRENGTH, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    materials.set(key, material);
  }
  const halo = new THREE.Sprite(material);
  halo.name = 'halo';
  halo.scale.setScalar(radius * SPREAD * 2);
  halo.position.z = radius * 0.3;
  halo.raycast = () => {}; // never picked or hovered
  halo.userData.noBounds = true;
  return halo;
}

/** A white dot fading to nothing at its rim (shared by every halo). */
function renderHalo_texture(): THREE.Texture {
  if (texture) return texture;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const fade = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
