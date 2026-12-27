// @file The red flash of whoever is hit: its body and what it wears turn red at once and get their colors back within half a second.
//
// Materials are shared between astronauts and things, so each flash paints copies (same shader: nothing compiles) and
// puts the own ones back after. Lights (discs, halos) keep their own colors: they tell a state.
import * as THREE from 'three';

/** Seconds a flash lasts, and how red it gets: `least` for a hit of 1 point, `point` more for each other, at most 1. */
const SECONDS = 0.55;
const STRENGTH = { least: 0.55, point: 0.15 };
const RED = new THREE.Color(1, 0.01, 0.01);
/** Red light of its own at full strength, so it shows at night too. */
const GLOW = new THREE.Color(0.75, 0, 0);

interface RenderHurtPainted {
  mesh: THREE.Mesh;
  own: THREE.Material | THREE.Material[];
  painted: THREE.Material | THREE.Material[];
}

interface RenderHurtFlash {
  time: number;
  strength: number;
  meshes: RenderHurtPainted[];
  copies: Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>;
}

const flashes = new Map<THREE.Object3D, RenderHurtFlash>();

/** `body` (and `worn`: what it carries, drawn apart) was hit for `points`. */
export function renderHurt_start(body: THREE.Object3D, worn: readonly THREE.Object3D[], points: number): void {
  const strength = Math.min(1, STRENGTH.least + STRENGTH.point * (points - 1));
  const running = flashes.get(body);
  if (running) renderHurt_end(body, running); // what it wears may have changed
  const flash: RenderHurtFlash = { time: 0, strength, meshes: [], copies: new Map() };
  const renderHurt_copy = (own: THREE.Material): THREE.Material => {
    const standard = own as THREE.MeshStandardMaterial;
    if (!standard.isMeshStandardMaterial) return own;
    let copy = flash.copies.get(standard);
    if (!copy) {
      copy = standard.clone();
      copy.onBeforeCompile = standard.onBeforeCompile; // clone leaves these out
      copy.customProgramCacheKey = standard.customProgramCacheKey;
      flash.copies.set(standard, copy);
    }
    return copy;
  };
  for (const root of [body, ...worn]) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.light || mesh.name === 'disc') return;
      const own = mesh.material;
      const painted = Array.isArray(own) ? own.map(renderHurt_copy) : renderHurt_copy(own);
      mesh.material = painted;
      flash.meshes.push({ mesh, own, painted });
    });
  }
  flashes.set(body, flash);
  renderHurt_paint(flash);
}

/** Each frame. */
export function renderHurt_step(dt: number): void {
  for (const [body, flash] of flashes) {
    flash.time += dt;
    if (flash.time >= SECONDS) renderHurt_end(body, flash);
    else renderHurt_paint(flash);
  }
}

function renderHurt_paint(flash: RenderHurtFlash): void {
  const red = flash.strength * (1 - flash.time / SECONDS) ** 1.5;
  for (const [own, copy] of flash.copies) {
    copy.color.copy(own.color).lerp(RED, red);
    copy.emissive.copy(own.emissive).lerp(GLOW, red);
    copy.emissiveIntensity = THREE.MathUtils.lerp(own.emissiveIntensity, 1, red);
  }
}

function renderHurt_end(body: THREE.Object3D, flash: RenderHurtFlash): void {
  for (const { mesh, own, painted } of flash.meshes) if (mesh.material === painted) mesh.material = own;
  for (const copy of flash.copies.values()) copy.dispose();
  flashes.delete(body);
}
