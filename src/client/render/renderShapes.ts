// @file Low-poly meshes for each thing type (and generated species from their look numbers). Built once per type, then cloned.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderGrass_build } from './renderGrass';

/** How a generated species looks (numbers from its genome). */
export interface RenderShapesLook {
  /** 0 blob, 1 spiky, 2 tall, 3 flat, 4 legged. */
  shape: number;
  /** 0..359 */
  hue: number;
  /** World units. */
  size: number;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export function renderShapes_material(color: number, options: { emissive?: number; opacity?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${options.emissive ?? 0}|${options.opacity ?? 1}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    if (options.emissive) {
      material.emissive = new THREE.Color(options.emissive);
      material.emissiveIntensity = 1.2;
    }
    if (options.opacity !== undefined && options.opacity < 1) {
      material.transparent = true;
      material.opacity = options.opacity;
      material.depthWrite = false;
    }
    materialCache.set(key, material);
  }
  return material;
}

/**
 * Soft look: welds the corners shared by faces and averages their normals, so even boxes and polyhedra shade smoothly
 * (no visible facets). Drops UVs (nothing is textured).
 */
export function renderShapes_smooth(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const welded = mergeVertices(geometry, 1e-4);
  welded.computeVertexNormals();
  // Welding drops the shape's numbers: keep them for the labs' hover text.
  welded.userData.shape = { type: geometry.type, ...(geometry as { parameters?: object }).parameters };
  return welded;
}

function renderShapes_mesh(geometry: THREE.BufferGeometry, color: number, y: number, options?: { emissive?: number; opacity?: number }): THREE.Mesh {
  const mesh = new THREE.Mesh(renderShapes_smooth(geometry), renderShapes_material(color, options));
  mesh.position.y = y;
  return mesh;
}

/** The fixed (not generated) type keys with a shape of their own, for the model lab. */
export const renderShapes_FIXED_KEYS = [
  'rock', 'boulder', 'tree', 'menhir', 'dust', 'tank', 'ductTape', 'helmet', 'backpack', 'jetpack', 'battery', 'fruit', 'redBerry',
  'healRoot', 'oxygenBubble', 'copper', 'ship', 'otherShip', 'base', 'wood', 'spark', 'torch', 'beam', 'robot',
];

/** Names of the volumes of multi-part shapes, in the order they are added (the labs show them on hover, as parts). */
const VOLUME_NAMES: Record<string, string[]> = {
  tree: ['trunk', 'crown'],
  helmet: ['glass', 'neckRing', 'antenna', 'antennaBox'],
  ship: ['hull', 'nose', 'leg1', 'leg2', 'leg3'],
  otherShip: ['hull', 'nose', 'leg1', 'leg2', 'leg3'],
  base: ['dome', 'ringWall', 'antenna', 'door'],
  torch: ['handle', 'flame'],
  robot: ['body', 'head', 'eye'],
  species: ['body', 'leg1', 'leg2', 'leg3', 'leg4'],
};

/** Names a shape's volumes (VOLUME_NAMES, else the type key, numbered when there are several). */
function renderShapes_name(g: THREE.Object3D, key: string): void {
  const names = VOLUME_NAMES[key];
  g.children.forEach((child, i) => {
    child.name ||= names?.[i] ?? (g.children.length > 1 ? `${key}${i + 1}` : key);
  });
}

/** A new object for a fixed type key. Its local +Y is up, +Z is facing; origin at its feet. */
export function renderShapes_build(typeKey: string, look?: RenderShapesLook): THREE.Object3D {
  const g = new THREE.Group();
  switch (typeKey) {
    case 'rock': g.add(renderShapes_mesh(new THREE.DodecahedronGeometry(0.17), 0x8a8378, 0.12)); break;
    case 'boulder': g.add(renderShapes_mesh(new THREE.DodecahedronGeometry(0.45), 0x7a746b, 0.35)); break;
    case 'tree': {
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.9, 6), 0x6b4a2e, 0.45));
      g.add(renderShapes_mesh(new THREE.ConeGeometry(0.55, 1.8, 6), 0x2e6b3a, 1.6));
      break;
    }
    case 'menhir': g.add(renderShapes_mesh(new THREE.BoxGeometry(0.4, 2.2, 0.3), 0x9c9a92, 1.1)); break;
    case 'dust': g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 6), 0xb59b6a, 0.06)); break;
    case 'tank': g.add(renderShapes_mesh(new THREE.CapsuleGeometry(0.1, 0.22, 3, 8), 0xd8dde6, 0.2)); break;
    case 'ductTape': g.add(renderShapes_mesh(new THREE.TorusGeometry(0.08, 0.035, 4, 10), 0xb0b4bb, 0.05)); break;
    case 'helmet': {
      // Glass dodecahedron (the head shows through) on a white neck ring. Origin at its bottom (see renderActor).
      const r = 0.34; // = renderActor_HELMET_RADIUS
      g.add(renderShapes_mesh(new THREE.DodecahedronGeometry(r), 0xcfe8ff, r, { opacity: 0.3, emissive: 0x0a1620 }));
      g.add(renderShapes_mesh(new THREE.TorusGeometry(r * 0.62, 0.025, 4, 10).rotateX(Math.PI / 2), 0xf2f2f2, r * 0.25));
      // Antenna: a thin triangular prism on the left side, leaning slightly out and back.
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 3).rotateZ(-0.12).rotateX(-0.1).translate(r * 0.85, 0, -0.04), 0xd8dce2, r * 1.45));
      // A small box at the antenna's base, half sunk into the glass.
      g.add(renderShapes_mesh(new THREE.BoxGeometry(0.07, 0.06, 0.07).rotateZ(-0.12).translate(r * 0.82, 0, -0.025), 0x8e949c, r * 0.97));
      break;
    }
    case 'grass': g.add(renderGrass_build()); break;
    case 'backpack': g.add(renderShapes_mesh(renderShapes_chamferedBox(0.38, 0.4, 0.2, 0.07), 0x55606e, 0.2)); break;
    case 'jetpack': g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.35, 8), 0x3a3f47, 0.18)); break;
    case 'battery': g.add(renderShapes_mesh(new THREE.BoxGeometry(0.12, 0.2, 0.12), 0xe0b030, 0.1, { emissive: 0x302000 })); break;
    case 'fruit': g.add(renderShapes_mesh(new THREE.IcosahedronGeometry(0.1, 0), 0xf08a24, 0.1)); break;
    case 'redBerry': g.add(renderShapes_mesh(new THREE.IcosahedronGeometry(0.07, 0), 0xc0182a, 0.07)); break;
    case 'healRoot': g.add(renderShapes_mesh(new THREE.ConeGeometry(0.06, 0.3, 5), 0xc8a0e8, 0.15)); break;
    case 'oxygenBubble': g.add(renderShapes_mesh(new THREE.IcosahedronGeometry(0.3, 1), 0x9fd8ff, 0.5, { opacity: 0.45, emissive: 0x103040 })); break;
    case 'copper': g.add(renderShapes_mesh(new THREE.OctahedronGeometry(0.15), 0xc06a3a, 0.12)); break;
    case 'ship': {
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.6, 1.2, 2.6, 8), 0xdfe3ea, 1.3));
      g.add(renderShapes_mesh(new THREE.ConeGeometry(0.6, 0.9, 8), 0xc0392b, 3.05));
      for (let i = 0; i < 3; i++) {
        const leg = renderShapes_mesh(new THREE.BoxGeometry(0.12, 0.9, 0.5), 0x8a9099, 0.45);
        leg.position.set(Math.cos((i * Math.PI * 2) / 3) * 1.2, 0.45, Math.sin((i * Math.PI * 2) / 3) * 1.2);
        g.add(leg);
      }
      break;
    }
    case 'otherShip': {
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.6, 1.2, 2.6, 8), 0xc9ced6, 1.3));
      g.add(renderShapes_mesh(new THREE.ConeGeometry(0.6, 0.9, 8), 0x2f6fb0, 3.05));
      for (let i = 0; i < 3; i++) {
        const leg = renderShapes_mesh(new THREE.BoxGeometry(0.12, 0.9, 0.5), 0x8a9099, 0.45);
        leg.position.set(Math.cos((i * Math.PI * 2) / 3 + 0.5) * 1.2, 0.45, Math.sin((i * Math.PI * 2) / 3 + 0.5) * 1.2);
        g.add(leg);
      }
      break;
    }
    case 'base': {
      // The colony: a dome on a ring wall, an antenna, a lit door.
      g.add(renderShapes_mesh(new THREE.SphereGeometry(1.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xe8e2d0, 0.35));
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(1.55, 1.6, 0.4, 16), 0x9a948a, 0.2));
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5), 0x6a6f76, 2.3));
      const door = renderShapes_mesh(new THREE.BoxGeometry(0.5, 0.7, 0.1), 0xffd27a, 0.35, { emissive: 0x805010 });
      door.position.z = 1.5;
      g.add(door);
      break;
    }
    case 'wood': g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 5).rotateZ(Math.PI / 2), 0x8b5a2b, 0.06)); break;
    case 'spark': g.add(renderShapes_mesh(new THREE.OctahedronGeometry(0.06), 0xffe066, 0.1, { emissive: 0xffaa00 })); break;
    case 'torch': {
      g.add(renderShapes_mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 5), 0x8b5a2b, 0.25));
      g.add(renderShapes_mesh(new THREE.OctahedronGeometry(0.1), 0xffb030, 0.55, { emissive: 0xff7700 }));
      break;
    }
    case 'beam': g.add(renderShapes_mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), 0x9aa3ad, 0.06)); break;
    case 'robot': {
      g.add(renderShapes_mesh(new THREE.BoxGeometry(0.5, 0.6, 0.4), 0x7d8a96, 0.6));
      g.add(renderShapes_mesh(new THREE.BoxGeometry(0.3, 0.25, 0.3), 0xa9b4bf, 1.05));
      g.add(renderShapes_mesh(new THREE.BoxGeometry(0.08, 0.05, 0.02), 0x40e0ff, 1.08, { emissive: 0x00a0c0 }));
      break;
    }
    default: g.add(renderShapes_species(look ?? { shape: 0, hue: 300, size: 0.4 }));
  }
  renderShapes_name(g, typeKey);
  return g;
}

/** A box with its edges cut at 45° (chamfer = how much each edge loses). */
function renderShapes_chamferedBox(width: number, height: number, depth: number, chamfer: number): THREE.BufferGeometry {
  const [w, h, d] = [width / 2, height / 2, depth / 2];
  const points: THREE.Vector3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    points.push(new THREE.Vector3(x * (w - chamfer), y * h, z * (d - chamfer)));
    points.push(new THREE.Vector3(x * w, y * (h - chamfer), z * (d - chamfer)));
    points.push(new THREE.Vector3(x * (w - chamfer), y * (h - chamfer), z * d));
  }
  return new ConvexGeometry(points);
}

function renderShapes_species(look: RenderShapesLook): THREE.Object3D {
  const color = new THREE.Color().setHSL(look.hue / 360, 0.6, 0.5).getHex();
  const s = look.size;
  const g = new THREE.Group();
  switch (look.shape) {
    case 1: g.add(renderShapes_mesh(new THREE.OctahedronGeometry(s * 0.5, 0), color, s * 0.5)); break;
    case 2: g.add(renderShapes_mesh(new THREE.ConeGeometry(s * 0.25, s * 1.6, 5), color, s * 0.8)); break;
    case 3: g.add(renderShapes_mesh(new THREE.CylinderGeometry(s * 0.6, s * 0.6, s * 0.12, 7), color, s * 0.06)); break;
    case 4: {
      g.add(renderShapes_mesh(new THREE.SphereGeometry(s * 0.35, 7, 5), color, s * 0.75));
      for (let i = 0; i < 4; i++) {
        const leg = renderShapes_mesh(new THREE.CylinderGeometry(s * 0.05, s * 0.05, s * 0.6, 4), color, s * 0.3);
        leg.position.x = (i % 2 ? 1 : -1) * s * 0.22;
        leg.position.z = (i < 2 ? 1 : -1) * s * 0.18;
        g.add(leg);
      }
      break;
    }
    default: g.add(renderShapes_mesh(new THREE.IcosahedronGeometry(s * 0.45, 1), color, s * 0.45));
  }
  renderShapes_name(g, 'species');
  return g;
}
