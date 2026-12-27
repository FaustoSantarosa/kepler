// @file The astronaut's chest medallion: a thin hexagonal prism with the lamp (a spot light casting shadows, crew only), a hexagon disc that glows while the lamp is on, and a very faint glowing cone along the beam.
import * as THREE from 'three';
import { renderActorShape_hexPrism } from './renderActorShape';
import { renderHalo_create } from './renderHalo';
import { renderModel_material } from './renderModel';
import { renderQuality_on } from './renderQuality';

/** The medallion: a regular hexagon this far from its middle to a side point, this thick (front to back). */
const RADIUS = 0.09;
const DEPTH = 0.05;
/** The lamp's disc on the medallion's front. */
const DISC_RADIUS = 0.056;
/** The lamp sits this far in front of the medallion's face (the medallion and the body never shadow it). */
const LAMP_OUT = 0.03;
/** Lamp brightness at full night, its beam's half-angle (radians) and reach. */
export const renderActorLamp_INTENSITY = 45;
const INTENSITY = renderActorLamp_INTENSITY;
const ANGLE = 0.8;
/** The beam's soft edge: the outer part of its angle where the light fades out. */
const PENUMBRA = 0.6;
const REACH = 18;
/** Where the beam points, from the lamp (forward and down). */
const AIM = new THREE.Vector3(0, -1.7, 2.62).normalize();
/** The glow cone: how far it reaches and how bright it is at full night (added light, fading to nothing at its end). */
const CONE_LENGTH = 2.6;
const CONE_OPACITY = 0.12;
/** Red light looks dimmer: the cone this much stronger while hurt. */
const CONE_HURT = 2;
/** The light's color, and while the astronaut is hurt (low on health): lamp, disc, halo, cone and bounce. */
const COLOR = 0xfff2dc;
export const renderActorLamp_HURT = 0xff1a10;
/** Lamps lit since the last renderActorLamp_takeLit (each once; a few at most, so a lab that never takes them stays bounded). */
const lit: THREE.SpotLight[] = [];
const MAX_LIT = 8;
/** A lamp's beam half-angle (radians). */
export const renderActorLamp_ANGLE = ANGLE;

interface RenderActorLampParts {
  lamp: THREE.SpotLight | null;
  disc: THREE.Mesh;
  halo: THREE.Sprite;
  on: THREE.Material;
  off: THREE.Material;
  /** The disc and the halo while hurt. */
  onHurt: THREE.Material;
  haloHurt: THREE.Sprite;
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
  const halo = renderHalo_create(0xffe9b8, DISC_RADIUS);
  halo.visible = false;
  const haloHurt = renderHalo_create(renderActorLamp_HURT, DISC_RADIUS);
  haloHurt.visible = false;
  disc.add(halo, haloHurt);
  medallion.add(body, disc);
  let lamp: THREE.SpotLight | null = null;
  let cone: THREE.Mesh | null = null;
  if (withLamp) {
    lamp = new THREE.SpotLight(COLOR, 0, REACH, ANGLE, PENUMBRA, 1.2);
    lamp.position.set(0, 0, DEPTH / 2 + LAMP_OUT); // all three: a new spot light starts 1 up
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
  medallion.userData.lampParts = { lamp, disc, halo, on, off, onHurt: renderModel_material(renderActorLamp_HURT, { emissive: renderActorLamp_HURT }), haloHurt, cone } satisfies RenderActorLampParts;
  return { medallion, lamp };
}

/**
 * The beam's glow: an open cone exactly as wide as the light, from the lamp along -y. Brightest at the lamp, fading to
 * nothing at its end; faint where it is seen edge-on, so its rim fades out like the light's soft edge.
 */
function renderActorLamp_cone(): THREE.Mesh {
  const geometry = new THREE.ConeGeometry(CONE_LENGTH * Math.tan(ANGLE), CONE_LENGTH, 32, 8, true).translate(0, -CONE_LENGTH / 2, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(COLOR) }, uOpacity: { value: 0 }, uLength: { value: CONE_LENGTH } },
    vertexShader: /* glsl */ `
      uniform float uLength;
      varying float vAlong;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vAlong = clamp(-position.y / uLength, 0.0, 1.0);
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-view.xyz);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlong;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float fade = (1.0 - vAlong) * (1.0 - vAlong);
        gl_FragColor = vec4(uColor * uOpacity * fade * pow(facing, 1.5), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(geometry, material);
  cone.name = 'beam';
  cone.raycast = () => {}; // never picked or hovered
  cone.userData.noBounds = true; // nor counted in the lab's framing
  cone.visible = false;
  return cone;
}

/** Each frame: the lamp follows how dark it is (0 day … 1 night); the disc glows and the cone shows while it is on. Hurt: all of it is red. */
export function renderActorLamp_update(medallion: THREE.Object3D | undefined, night: number, hurt = false): void {
  const parts = medallion?.userData.lampParts as RenderActorLampParts | undefined;
  if (!parts) return;
  const on = !!parts.lamp && night > 0.02; // off by day: no shadow map rendered for it
  if (parts.lamp) {
    parts.lamp.visible = on;
    parts.lamp.castShadow = renderQuality_on('lampShadows');
    parts.lamp.intensity = night * INTENSITY;
    parts.lamp.color.setHex(hurt ? renderActorLamp_HURT : COLOR);
    if (on && !lit.includes(parts.lamp)) {
      if (lit.length >= MAX_LIT) lit.shift();
      lit.push(parts.lamp);
    }
  }
  parts.disc.material = on ? (hurt ? parts.onHurt : parts.on) : parts.off;
  parts.halo.visible = on && !hurt;
  parts.haloHurt.visible = on && hurt;
  if (parts.cone) {
    parts.cone.visible = on;
    const { uOpacity, uColor } = (parts.cone.material as THREE.ShaderMaterial).uniforms;
    uOpacity.value = night * CONE_OPACITY * (hurt ? CONE_HURT : 1);
    (uColor.value as THREE.Color).setHex(hurt ? renderActorLamp_HURT : COLOR);
  }
}

/** Once a frame: the chest lamps lit since the last call (for what they light with no real light: rain), then forgotten. */
export function renderActorLamp_takeLit(out: THREE.SpotLight[]): THREE.SpotLight[] {
  out.length = 0;
  out.push(...lit);
  lit.length = 0;
  return out;
}
