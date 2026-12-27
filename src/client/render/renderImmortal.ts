// @file The immortal of the history (gameTales_drawn, gameImmortal): what it was before (an astronaut, one of a people, an animal, a robot), pale and lit from inside, in the air over broken rings, with a halo. One a game at most.
import * as THREE from 'three';
import { renderHalo_create } from './renderHalo';
import { renderSpecies_build } from './renderSpecies';

const GLOW = 0xfff0b8;
const RINGS = 0x9fe8ff;
/** How high its middle floats, and how big it is (world units). */
const UP = 0.95;
const SHARDS = 9;

const skin = new THREE.MeshLambertMaterial({ color: 0xf4f0ff, emissive: GLOW, emissiveIntensity: 0.55, flatShading: true });
const stone = new THREE.MeshLambertMaterial({ color: 0xdff6ff, emissive: RINGS, emissiveIntensity: 0.8, flatShading: true });

/** `form`: the place of what it was in gameTales' list (0 astronaut, 1 alien, 2 animal, 3 robot). */
export function renderImmortal_build(form: number): THREE.Object3D {
  const group = new THREE.Group();
  group.name = 'immortal';
  const body = form === 1 || form === 2 ? renderImmortal_life(form) : renderImmortal_figure(form === 3);
  body.position.y = UP;
  group.add(body);
  for (let i = 0; i < SHARDS; i++) {
    const a = (i * 2 * Math.PI) / SHARDS;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.05 + 0.03 * (i % 3)), stone);
    shard.scale.set(0.6, 1.8, 0.6);
    shard.position.set(Math.cos(a) * 0.62, UP + 0.1 + 0.22 * Math.sin(a * 2), Math.sin(a) * 0.62);
    shard.rotation.set(a, a * 2, 0.4);
    group.add(shard);
  }
  for (const [radius, y, tilt] of [[0.5, 0.12, 0], [0.34, 0.3, 0.25]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 4, 24, Math.PI * 1.7), stone);
    ring.position.y = y;
    ring.rotation.set(Math.PI / 2 + tilt, 0, radius * 9);
    group.add(ring);
  }
  const halo = renderHalo_create(GLOW, 0.42);
  halo.position.y = UP + 0.25;
  halo.userData.noBounds = true;
  group.add(halo);
  return group;
}

/** One with arms open: round for the astronaut, square for the robot. */
function renderImmortal_figure(square: boolean): THREE.Object3D {
  const figure = new THREE.Group();
  const renderImmortal_add = (geometry: THREE.BufferGeometry, x: number, y: number, turn = 0) => {
    const mesh = new THREE.Mesh(geometry, skin);
    mesh.position.set(x, y, 0);
    mesh.rotation.z = turn;
    figure.add(mesh);
  };
  const renderImmortal_limb = (width: number, length: number) => (square ? new THREE.BoxGeometry(width * 1.7, length + width, width * 1.7) : new THREE.CapsuleGeometry(width, length, 3, 8));
  renderImmortal_add(square ? new THREE.BoxGeometry(0.3, 0.26, 0.28) : new THREE.IcosahedronGeometry(0.19, 1), 0, 0.46);
  renderImmortal_add(square ? new THREE.BoxGeometry(0.34, 0.4, 0.22) : new THREE.CapsuleGeometry(0.13, 0.22, 3, 8), 0, 0.1);
  for (const side of [-1, 1]) {
    renderImmortal_add(renderImmortal_limb(0.05, 0.3), side * 0.32, 0.26, side * -1.05);
    renderImmortal_add(renderImmortal_limb(0.055, 0.28), side * 0.09, -0.32, side * 0.08);
  }
  return figure;
}

/** One of a people, or an animal: a body of life, in its light. */
function renderImmortal_life(form: number): THREE.Object3D {
  const body = renderSpecies_build({ shape: form === 1 ? 2 : 4, hue: 45, size: form === 1 ? 1 : 0.8 });
  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = skin;
  });
  return body;
}
