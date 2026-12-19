// @file Draws the planet, the players and the follow camera with Three.js. Reads snapshots; never changes game state.
import * as THREE from 'three';
import { config_PLANET_RADIUS } from '../../shared/config';
import type { PeerProtocolPlayerState } from '../../shared/peerProtocol';

const PLAYER_HEIGHT = 1.6;
const PLAYER_RADIUS = 0.4;
const LANDMARK_COUNT = 70;
/** Higher = displayed objects catch up with the latest snapshot faster. */
const SMOOTHING = 12;

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
const meshesById = new Map<string, THREE.Group>();

export function renderWorld_create(container: HTMLElement): void {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1026);
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  camera.position.set(0, 0, config_PLANET_RADIUS * 4);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x203040, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(30, 40, 20);
  scene.add(sun);

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(config_PLANET_RADIUS, 48, 32),
    new THREE.MeshStandardMaterial({ color: 0x4f9a5a, flatShading: true }),
  );
  scene.add(planet);
  renderWorld_addLandmarks();

  renderWorld_resize();
  window.addEventListener('resize', renderWorld_resize);
}

/** Draws one frame. `localId` is the player the camera follows ('' = none, show the whole planet). */
export function renderWorld_draw(players: PeerProtocolPlayerState[], localId: string, dt: number): void {
  const blend = 1 - Math.exp(-SMOOTHING * dt);
  const seen = new Set<string>();

  for (const player of players) {
    seen.add(player.id);
    let mesh = meshesById.get(player.id);
    const target = renderWorld_playerTransform(player);
    if (!mesh) {
      mesh = renderWorld_createPlayerMesh(player.id);
      mesh.position.copy(target.position);
      mesh.quaternion.copy(target.quaternion);
      meshesById.set(player.id, mesh);
      scene.add(mesh);
    }
    mesh.position.lerp(target.position, blend);
    mesh.quaternion.slerp(target.quaternion, blend);
  }

  for (const [id, mesh] of meshesById) {
    if (seen.has(id)) continue;
    scene.remove(mesh);
    meshesById.delete(id);
  }

  renderWorld_updateCamera(meshesById.get(localId), blend);
  renderer.render(scene, camera);
}

function renderWorld_playerTransform(player: PeerProtocolPlayerState): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const up = new THREE.Vector3(...player.position);
  const forward = new THREE.Vector3(...player.forward);
  const right = new THREE.Vector3().crossVectors(up, forward);
  const rotation = new THREE.Matrix4().makeBasis(right, up, forward); // local +Z = facing direction
  return {
    position: up.clone().multiplyScalar(config_PLANET_RADIUS),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(rotation),
  };
}

function renderWorld_createPlayerMesh(id: string): THREE.Group {
  const color = new THREE.Color().setHSL(renderWorld_hash(id), 0.7, 0.55);
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(PLAYER_RADIUS, PLAYER_HEIGHT - PLAYER_RADIUS * 2, 4, 12),
    new THREE.MeshStandardMaterial({ color }),
  );
  body.position.y = PLAYER_HEIGHT / 2;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  nose.position.set(0, PLAYER_HEIGHT * 0.75, PLAYER_RADIUS); // shows which way the player faces
  group.add(body, nose);
  return group;
}

/** Third-person camera behind and above the local player, with "up" pointing away from the planet. */
function renderWorld_updateCamera(target: THREE.Group | undefined, blend: number): void {
  if (!target) {
    camera.up.set(0, 1, 0);
    camera.position.lerp(new THREE.Vector3(0, 0, config_PLANET_RADIUS * 4), blend);
    camera.lookAt(0, 0, 0);
    return;
  }
  const up = target.position.clone().normalize();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(target.quaternion);
  const desired = target.position.clone().addScaledVector(up, 5).addScaledVector(forward, -8);
  camera.position.lerp(desired, blend);
  camera.up.lerp(up, blend).normalize();
  camera.lookAt(target.position.clone().addScaledVector(forward, 3));
}

/** Rocks and trees at fixed places (same seed for everyone) so movement is visible. */
function renderWorld_addLandmarks(): void {
  const random = renderWorld_seededRandom(42);
  const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x2e6b3a, flatShading: true });
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x8a8378, flatShading: true });
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const up = new THREE.Vector3(Math.sqrt(1 - z * z) * Math.cos(angle), Math.sqrt(1 - z * z) * Math.sin(angle), z);
    const isTree = random() > 0.4;
    const size = 0.5 + random();
    const mesh = isTree
      ? new THREE.Mesh(new THREE.ConeGeometry(0.6 * size, 2.2 * size, 6), treeMaterial)
      : new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 * size), rockMaterial);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    mesh.position.copy(up).multiplyScalar(config_PLANET_RADIUS + (isTree ? 1.1 * size : 0.2));
    scene.add(mesh);
  }
}

function renderWorld_resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

/** Deterministic pseudo-random numbers in [0, 1) (mulberry32). */
function renderWorld_seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same id -> same number in [0, 1), used to give each player a stable color. */
function renderWorld_hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return (h % 360) / 360;
}
