// @file A squirt of any liquid (renderLiquid presets): a jet that leaves a nozzle, falls in an arc, breaks into drops, splashes and leaves a puddle that soaks away. Drawing only; numbers in renderLiquidSquirt.config.json (materials lab).
//
// The jet is a row of beads thrown one after the other; beads still joined are drawn as one tube, thinner as they part.
// Everything lives in the parent's frame, +Y up, over a floor the caller gives. Its look is the liquid's own material
// (renderLiquidSquirtShader), so a change to a preset changes its squirts too.
import * as THREE from 'three';
import { renderLiquid_haloMaterial, renderLiquid_material, renderLiquid_setLook } from './renderLiquid';
import type { RenderLiquidLook } from './renderLiquid';
import config from './renderLiquidSquirt.config.json';
import type { RenderLiquidSquirtMesh } from './renderLiquidSquirtMesh';
import { renderLiquidSquirtMesh_create, renderLiquidSquirtMesh_draw, renderLiquidSquirtMesh_puddle } from './renderLiquidSquirtMesh';
import { renderLiquidSquirtShader_VERTEX } from './renderLiquidSquirtShader';

export interface RenderLiquidSquirtConfig {
  /** Jet's half width; speed at no power and at full power (units, seconds; a squirt of size 1). */
  radius: number;
  speedLeast: number;
  speedMost: number;
  gravity: number;
  /** Beads a second, and how much each strays from the jet's way (share of its speed). */
  rate: number;
  spread: number;
  /** Breaking up: seconds until it pinches fully, how much (0..1), and how far apart the lumps are (in half widths). */
  breakSeconds: number;
  pinch: number;
  lump: number;
  /** Drops a landing bead throws up (chance), and how fast. */
  splash: number;
  splashSpeed: number;
  /** Puddle: its biggest half width, and seconds to soak away. */
  puddle: number;
  puddleSeconds: number;
  /** One unit of the liquid's settings, in half widths of the jet. */
  miniature: number;
}

/** Live: the materials lab changes it. */
export const renderLiquidSquirt_CONFIG: RenderLiquidSquirtConfig = { ...config };

export interface RenderLiquidSquirtBead {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  r: number;
  /** Place along the jet, and whether it hangs on to the one before it. */
  along: number;
  joined: boolean;
}

export interface RenderLiquidSquirt {
  group: THREE.Group;
  size: number;
  beads: RenderLiquidSquirtBead[];
  drops: RenderLiquidSquirtBead[];
  puddle: { at: THREE.Vector3; much: number; dry: number };
  owed: number;
  flows: boolean;
  /** Beads thrown so far. */
  thrown: number;
  material: THREE.ShaderMaterial;
  halo: THREE.ShaderMaterial;
  mesh: RenderLiquidSquirtMesh;
}

/** Most beads and drops at once. */
export const renderLiquidSquirt_BEADS = 90;
export const renderLiquidSquirt_DROPS = 26;

/** `size`: 1 = as the config (a creature's); lengths grow with it, speeds with its root, so the arc keeps its shape. */
export function renderLiquidSquirt_create(parent: THREE.Object3D, look: RenderLiquidLook, size = 1): RenderLiquidSquirt {
  const material = renderLiquid_material(look);
  material.vertexShader = renderLiquidSquirtShader_VERTEX;
  material.uniforms.uMini = { value: 1 };
  const halo = renderLiquid_haloMaterial(material);
  halo.vertexShader = renderLiquidSquirtShader_VERTEX;
  const group = new THREE.Group();
  group.name = 'squirt';
  const mesh = renderLiquidSquirtMesh_create(group, material, halo);
  parent.add(group);
  const squirt: RenderLiquidSquirt = { group, size, beads: [], drops: [], puddle: { at: new THREE.Vector3(), much: 0, dry: 0 }, owed: 0, flows: false, thrown: 0, material, halo, mesh };
  renderLiquidSquirt_setLook(squirt, look);
  return squirt;
}

export function renderLiquidSquirt_setLook(squirt: RenderLiquidSquirt, look: RenderLiquidLook): void {
  renderLiquid_setLook(squirt.material, look);
  // The depth given is already what you look through.
  squirt.material.uniforms.uDepthFlat.value = 1;
}

export function renderLiquidSquirt_dispose(squirt: RenderLiquidSquirt): void {
  squirt.group.removeFromParent();
  squirt.mesh.jet.dispose();
  squirt.mesh.film.dispose();
  squirt.material.dispose();
  squirt.halo.dispose();
}

/** Squirts for this frame: from `at` toward `direction` (unit), `power` 0..1. Not called = it stops, and what is out goes on falling. */
export function renderLiquidSquirt_emit(squirt: RenderLiquidSquirt, at: THREE.Vector3, direction: THREE.Vector3, power: number, dt: number): void {
  const c = renderLiquidSquirt_CONFIG;
  const speed = (c.speedLeast + (c.speedMost - c.speedLeast) * power) * Math.sqrt(squirt.size);
  // Slow small jets need no more beads than fast ones: the gap between two is what counts.
  squirt.owed += Math.min(dt, 0.1) * c.rate;
  while (squirt.owed >= 1) {
    squirt.owed -= 1;
    if (squirt.beads.length >= renderLiquidSquirt_BEADS) break;
    const renderLiquidSquirt_stray = (): number => (Math.random() - 0.5) * 2 * c.spread * speed;
    const velocity = direction.clone().multiplyScalar(speed * (1 + (Math.random() - 0.5) * c.spread)).add(new THREE.Vector3(renderLiquidSquirt_stray(), renderLiquidSquirt_stray(), renderLiquidSquirt_stray()).multiplyScalar(0.5));
    const age = squirt.owed / c.rate;
    const bead = { at: at.clone().addScaledVector(velocity, age), velocity, age, r: c.radius * squirt.size * (0.7 + 0.5 * power), along: (squirt.thrown++ * speed) / c.rate, joined: squirt.flows };
    squirt.beads.push(bead);
    squirt.flows = true;
  }
  squirt.puddle.dry = 0;
  squirt.material.userData.flowing = true;
}

/** Once a frame, after emitting: everything falls, lands, soaks away and is drawn. `floor`: the ground's height at x, z. */
export function renderLiquidSquirt_update(squirt: RenderLiquidSquirt, dt: number, floor: (x: number, z: number) => number): void {
  const c = renderLiquidSquirt_CONFIG;
  if (!squirt.material.userData.flowing) squirt.flows = false;
  squirt.material.userData.flowing = false;
  squirt.material.uniforms.uMini.value = Math.max(1e-4, c.radius * squirt.size * c.miniature);
  const { puddle } = squirt;
  let lost = false;
  const renderLiquidSquirt_fall = (list: RenderLiquidSquirtBead[], isDrop: boolean): RenderLiquidSquirtBead[] => list.filter((bead) => {
    bead.age += dt;
    bead.velocity.y -= c.gravity * dt;
    bead.at.addScaledVector(bead.velocity, dt);
    const ground = floor(bead.at.x, bead.at.z);
    if (lost) bead.joined = false;
    lost = bead.at.y < ground;
    if (!lost) return true;
    renderLiquidSquirt_land(squirt, bead, ground, isDrop);
    return false;
  });
  squirt.beads = renderLiquidSquirt_fall(squirt.beads, false);
  lost = false;
  squirt.drops = renderLiquidSquirt_fall(squirt.drops, true).slice(-renderLiquidSquirt_DROPS);
  puddle.dry += dt;
  if (puddle.dry > 0.5) puddle.much = Math.max(0, puddle.much - dt / Math.max(0.1, c.puddleSeconds));
  const busy = squirt.beads.length + squirt.drops.length > 0 || puddle.much > 0;
  squirt.group.visible = busy;
  if (!busy) return;
  renderLiquidSquirtMesh_draw(squirt.mesh, squirt.beads, squirt.drops, { breakSeconds: c.breakSeconds, pinch: c.pinch, lump: c.lump, gap: 1 / c.rate });
  renderLiquidSquirtMesh_puddle(squirt.mesh, puddle.at, c.puddle * squirt.size * Math.sqrt(puddle.much), c.radius * squirt.size, floor);
}

/** A bead reaches the ground: it feeds the puddle and throws up drops. */
function renderLiquidSquirt_land(squirt: RenderLiquidSquirt, bead: RenderLiquidSquirtBead, ground: number, isDrop: boolean): void {
  const c = renderLiquidSquirt_CONFIG;
  const { puddle } = squirt;
  bead.at.y = ground;
  puddle.dry = 0;
  // Far from the old puddle: a new one.
  const reach = c.puddle * squirt.size;
  if (puddle.much <= 0 || (!isDrop && puddle.at.distanceTo(bead.at) > reach * 2)) {
    puddle.at.copy(bead.at);
    if (puddle.much > 0) puddle.much *= 0.2;
  } else puddle.at.lerp(bead.at, isDrop ? 0.01 : 0.08);
  puddle.much = Math.min(1, puddle.much + (isDrop ? 0.004 : 0.035));
  if (isDrop || Math.random() > c.splash) return;
  const around = Math.random() * Math.PI * 2;
  const speed = c.splashSpeed * Math.sqrt(squirt.size) * (0.5 + Math.random() * 0.6);
  squirt.drops.push({ at: bead.at.clone().setY(ground + 0.001), velocity: new THREE.Vector3(Math.cos(around) * speed * 0.45 + bead.velocity.x * 0.12, speed, Math.sin(around) * speed * 0.45 + bead.velocity.z * 0.12), age: 0, r: bead.r * (0.3 + Math.random() * 0.35), along: Math.random() * squirt.size, joined: false });
}
