// @file Meshes for each thing type: fixed models come from data (renderModel), generated species from their look numbers. Built per call.
import * as THREE from 'three';
import { renderGrass_build } from './renderGrass';
import { renderModel_build, renderModel_data, renderModel_material, renderModel_smooth } from './renderModel';

/** How a generated species looks (numbers from its genome). */
export interface RenderShapesLook {
  /** 0 blob, 1 spiky, 2 tall, 3 flat, 4 legged. */
  shape: number;
  /** 0..359 */
  hue: number;
  /** World units. */
  size: number;
}

function renderShapes_mesh(geometry: THREE.BufferGeometry, color: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(renderModel_smooth(geometry), renderModel_material(color));
  mesh.position.y = y;
  return mesh;
}

/** The fixed (not generated) type keys with a model of their own (renderModels.config.json), for the model lab. */
export const renderShapes_FIXED_KEYS = Object.keys(renderModel_data()).filter((key) => key !== 'astronaut');

/** Names of a species' volumes, in the order they are added (the labs show them on hover, as parts). */
const SPECIES_NAMES = ['body', 'leg1', 'leg2', 'leg3', 'leg4'];

/** A new object for a type key. Its local +Y is up, +Z is facing; origin at its feet. */
export function renderShapes_build(typeKey: string, look?: RenderShapesLook): THREE.Object3D {
  const fixed = renderModel_build(typeKey);
  if (fixed) return fixed;
  if (typeKey === 'grass') {
    const g = new THREE.Group();
    const grass = renderGrass_build();
    grass.name ||= 'grass';
    g.add(grass);
    return g;
  }
  return renderShapes_species(look ?? { shape: 0, hue: 300, size: 0.4 });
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
  g.children.forEach((child, i) => (child.name ||= SPECIES_NAMES[i]));
  return g;
}
