// @file The astronaut's chest medallion: a thin hexagonal prism with the lamp (a spot light casting shadows, crew only), a hexagon disc that glows while the lamp is on, and a very faint glowing cone along the beam.
import * as THREE from 'three';
import { renderActorShape_hexPrism } from './renderActorShape';

/** The medallion: a regular hexagon this far from its middle to a side point, this thick (front to back). */
const RADIUS = 0.045;
const DEPTH = 0.025;
/** The lamp's disc on the medallion's front. */
const DISC_RADIUS = 0.028;
/** Lamp brightness at full night, its beam's half-angle (radians) and reach. */
const INTENSITY = 45;
const ANGLE = 0.8;
const REACH = 18;
/** Where the beam points, from the lamp (forward and down). */
const AIM = new THREE.Vector3(0, -1.7, 2.62).normalize();
/** The glow cone: how far it reaches and how bright it is at full night (added light, fading to nothing at its end). */
const CONE_LENGTH = 2.6;
const CONE_OPACITY = 0.07;

interface RenderActorLampParts {
  lamp: THREE.SpotLight | null;
  disc: THREE.Mesh;
  on: THREE.Material;
  off: THREE.Material;
  cone: THREE.Mesh | null;
}

/**
 * A new medallion (place it with the rest pose: its back on the torso's front). `mesh` builds a colored mesh from
 * the model data's pieces, `color` gives a color group's material.
 */
export function renderActorLamp_build(
  mesh: (geometry: THREE.BufferGeometry, fallback: string[], path: string) => THREE.Mesh,
  color: (name: string) => THREE.Material,
  withLamp: boolean,
): { medallion: THREE.Group; lamp: THREE.SpotLight | null } {
  const medallion = new THREE.Group();
  const half = RADIUS / 2;
  const body = mesh(renderActorShape_hexPrism(half, half * Math.sqrt(3), half, DEPTH), ['medallion', 'medallion'], 'torso/medallion');
  body.name = 'body';
  const on = color('lampLight');
  const off = color('lampOff');
  const disc = new THREE.Mesh(new THREE.CircleGeometry(DISC_RADIUS, 6), off);
  disc.name = 'disc';
  disc.position.z = DEPTH / 2 + 0.001;
  disc.userData.noShadowCast = true;
  medallion.add(body, disc);
  let lamp: THREE.SpotLight | null = null;
  let cone: THREE.Mesh | null = null;
  if (withLamp) {
    // Just in front of the disc, so neither the medallion nor the body shadows it.
    lamp = new THREE.SpotLight(0xfff2dc, 0, REACH, ANGLE, 0.6, 1.2);
    lamp.position.z = DEPTH / 2 + 0.02;
    lamp.target.position.copy(lamp.position).addScaledVector(AIM, 3);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.camera.near = 0.1;
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.02;
    lamp.visible = false;
    cone = renderActorLamp_cone();
    cone.position.copy(lamp.position);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), AIM);
    medallion.add(lamp, lamp.target, cone);
  }
  medallion.userData.lampParts = { lamp, disc, on, off, cone } satisfies RenderActorLampParts;
  return { medallion, lamp };
}

/** The beam's glow: an open cone as wide as the light, from the lamp along -y, bright at the lamp and fading out. */
function renderActorLamp_cone(): THREE.Mesh {
  const geometry = new THREE.ConeGeometry(CONE_LENGTH * Math.tan(ANGLE), CONE_LENGTH, 32, 6, true).translate(0, -CONE_LENGTH / 2, 0);
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const warm = new THREE.Color(0xfff2dc);
  for (let i = 0; i < pos.count; i++) {
    const fade = (1 + pos.getY(i) / CONE_LENGTH) ** 2; // 1 at the lamp, 0 at the far end
    colors.set([warm.r * fade, warm.g * fade, warm.b * fade], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(geometry, material);
  cone.name = 'beam';
  cone.raycast = () => {}; // never picked or hovered
  cone.visible = false;
  return cone;
}

/** Each frame: the lamp follows how dark it is (0 day … 1 night); the disc glows and the cone shows while it is on. */
export function renderActorLamp_update(medallion: THREE.Object3D | undefined, night: number): void {
  const parts = medallion?.userData.lampParts as RenderActorLampParts | undefined;
  if (!parts) return;
  const on = !!parts.lamp && night > 0.02; // off by day: no shadow map rendered for it
  if (parts.lamp) {
    parts.lamp.visible = on;
    parts.lamp.intensity = night * INTENSITY;
  }
  parts.disc.material = on ? parts.on : parts.off;
  if (parts.cone) {
    parts.cone.visible = on;
    (parts.cone.material as THREE.MeshBasicMaterial).opacity = night * CONE_OPACITY;
  }
}
