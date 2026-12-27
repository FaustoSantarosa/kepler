// @file Fixed models built from data (renderModels.config.json): parts with a shape, place, turn, size and color group; per-face colors.
//
// The data is live: the model lab edits it in place and rebuilds (renderModel_data). Rotations are in degrees. The
// astronaut's entry holds its colors, its rest pose (parts without a shape, matched by name: renderModel_pose) and
// its face colors; its geometry (cut capsules, lathes) is built in renderActor. Colors with `crew` follow the crew's
// hue: "hue" takes it, "tint" shifts the stored hue by a little of it (skin).
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import config from './renderModels.config.json';
import { renderHalo_create } from './renderHalo';
import { renderModelPaint_paint } from './renderModelPaint';
import { renderRockShape_DEFAULTS, renderRockShape_geometry } from './renderRockShape';
import { renderSeeThrough_add } from './renderSeeThrough';

/** A color group: base color, optional glow and see-through, optionally following the crew's hue. */
export interface RenderModelColor {
  color: string;
  emissive?: string;
  opacity?: number;
  crew?: 'hue' | 'tint';
}

/** A shape's type and its numbers (as renderModel_SHAPES lists them). */
export interface RenderModelShape {
  type: string;
  [key: string]: number | string;
}

/** One part: a shape (or, for the astronaut, a body part by name), its color group, its place in its parent. */
export interface RenderModelPart {
  name: string;
  shape?: RenderModelShape;
  color?: string;
  position: number[];
  /** Degrees, order XYZ. */
  rotation: number[];
  scale: number[];
  /** A light showing the thing's state (renderLights): level1…level5 (lit while that fifth of the tank holds
   * oxygen), comms (`off` color while the comm device is damaged), firing (lit while the jetpack fires). */
  light?: string;
  /** The light's color group while it is off (or broken); none: hidden while off. */
  off?: string;
  /** A box that can be pulled out along its height, its lower end staying (renderModel_stretch): how many times its length at most. */
  stretch?: number;
}

export interface RenderModelModel {
  colors: Record<string, RenderModelColor>;
  parts: RenderModelPart[];
  /** Per mesh path ("crown", "armL/sleeve"): face number → color group. */
  faces: Record<string, Record<string, string>>;
  /** Per mesh path: triangle number (in the shape's own order) → color group; over the faces. */
  triangles?: Record<string, Record<string, string>>;
  /** Code-built meshes (astronaut): per mesh path, the color group of each piece the code cuts it into. */
  base?: Record<string, string[]>;
}

export type RenderModelData = Record<string, RenderModelModel>;

/** What the model lab needs to find the data behind a mesh or body part. */
export interface RenderModelEdit {
  model: string;
  /** The mesh's path in the model (faces). */
  path?: string;
  /** Index in `parts` (shape parts) or the body part's name (astronaut). */
  part?: number;
  pose?: string;
}

const data = config as unknown as RenderModelData;

/** Every shape type with its numbers and their starting values (the lab's "add part"). */
export const renderModel_SHAPES: Record<string, Record<string, number>> = {
  /** `sharp` 1: flat faces with hard edges instead of the soft look. */
  box: { width: 0.3, height: 0.3, depth: 0.3, sharp: 0 },
  chamferedBox: { width: 0.4, height: 0.4, depth: 0.2, chamfer: 0.06, half: 0 },
  cylinder: { radiusTop: 0.1, radiusBottom: 0.1, height: 0.4, radialSegments: 8 },
  cone: { radius: 0.15, height: 0.4, radialSegments: 8 },
  capsule: { radius: 0.1, length: 0.2, capSegments: 3, radialSegments: 8 },
  sphere: { radius: 0.2, widthSegments: 12, heightSegments: 8, phiStart: 0, phiLength: 6.2832, thetaStart: 0, thetaLength: 3.1416 },
  dodecahedron: { radius: 0.2, detail: 0 },
  icosahedron: { radius: 0.2, detail: 0 },
  octahedron: { radius: 0.2, detail: 0 },
  torus: { radius: 0.15, tube: 0.04, radialSegments: 6, tubularSegments: 12 },
  /** A circular crown (flat ring) extruded along z, centered; its rims are always hard edges. */
  crown: { radius: 0.2, inner: 0.12, depth: 0.1, segments: 12 },
  /** A flat hexagon facing +z (flat top and bottom): disc lights. */
  disc: { radius: 0.03 },
  /** The parametric rock (renderRockShape: hulls of a point set; origin at its feet). */
  rock: { ...renderRockShape_DEFAULTS },
};

/** The live data (the lab edits it in place). */
export function renderModel_data(): RenderModelData {
  return data;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

export function renderModel_material(color: number, options: { emissive?: number; opacity?: number } = {}): THREE.MeshStandardMaterial {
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
    materialCache.set(key, renderSeeThrough_add(material));
  }
  return material;
}

/** A color group's material for a crew hue (0..1). */
export function renderModel_colorMaterial(spec: RenderModelColor | undefined, hue: number): THREE.MeshStandardMaterial {
  if (!spec) return renderModel_material(0xff00ff); // a missing group shows loud pink
  const color = new THREE.Color(spec.color);
  if (spec.crew) {
    const hsl = color.getHSL({ h: 0, s: 0, l: 0 });
    color.setHSL(spec.crew === 'hue' ? hue : (hsl.h + (hue % 0.05)) % 1, hsl.s, hsl.l);
  }
  const emissive = spec.emissive ? new THREE.Color(spec.emissive).getHex() : 0;
  return renderModel_material(color.getHex(), { emissive, opacity: spec.opacity });
}

/**
 * Soft look: welds the corners shared by faces and averages their normals, so even boxes and polyhedra shade smoothly
 * (no visible facets). Drops UVs (nothing is textured).
 */
export function renderModel_smooth(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const welded = mergeVertices(geometry, 1e-4);
  welded.computeVertexNormals();
  // Welding drops the shape's numbers: keep them for the labs' hover text.
  welded.userData.shape = { type: geometry.type, ...(geometry as { parameters?: object }).parameters };
  return welded;
}

/** A shape's geometry, smoothed. */
export function renderModel_geometry(shape: RenderModelShape): THREE.BufferGeometry {
  const renderModel_n = (key: string): number => {
    const v = shape[key];
    return typeof v === 'number' ? v : (renderModel_SHAPES[shape.type]?.[key] ?? 0);
  };
  const renderModel_i = (key: string): number => Math.max(0, Math.round(renderModel_n(key)));
  let g: THREE.BufferGeometry;
  switch (shape.type) {
    case 'box': g = new THREE.BoxGeometry(renderModel_n('width'), renderModel_n('height'), renderModel_n('depth')); break;
    case 'chamferedBox': g = renderModel_chamferedBox(renderModel_n('width'), renderModel_n('height'), renderModel_n('depth'), renderModel_n('chamfer'), Math.sign(renderModel_n('half'))); break;
    case 'cylinder': g = new THREE.CylinderGeometry(renderModel_n('radiusTop'), renderModel_n('radiusBottom'), renderModel_n('height'), Math.max(3, renderModel_i('radialSegments'))); break;
    case 'cone': g = new THREE.ConeGeometry(renderModel_n('radius'), renderModel_n('height'), Math.max(3, renderModel_i('radialSegments'))); break;
    case 'capsule': g = new THREE.CapsuleGeometry(renderModel_n('radius'), renderModel_n('length'), Math.max(1, renderModel_i('capSegments')), Math.max(3, renderModel_i('radialSegments'))); break;
    case 'sphere': g = new THREE.SphereGeometry(renderModel_n('radius'), Math.max(3, renderModel_i('widthSegments')), Math.max(2, renderModel_i('heightSegments')), renderModel_n('phiStart'), renderModel_n('phiLength'), renderModel_n('thetaStart'), renderModel_n('thetaLength')); break;
    case 'dodecahedron': g = new THREE.DodecahedronGeometry(renderModel_n('radius'), renderModel_i('detail')); break;
    case 'icosahedron': g = new THREE.IcosahedronGeometry(renderModel_n('radius'), renderModel_i('detail')); break;
    case 'octahedron': g = new THREE.OctahedronGeometry(renderModel_n('radius'), renderModel_i('detail')); break;
    case 'crown': g = renderModel_crown(renderModel_n('radius'), renderModel_n('inner'), renderModel_n('depth'), Math.max(3, renderModel_i('segments'))); break;
    case 'disc': g = new THREE.CircleGeometry(renderModel_n('radius'), 6); break;
    case 'rock': g = renderRockShape_geometry(Object.fromEntries(Object.keys(renderRockShape_DEFAULTS).map((k) => [k, renderModel_n(k)]))); break;
    case 'torus': g = new THREE.TorusGeometry(renderModel_n('radius'), renderModel_n('tube'), Math.max(2, renderModel_i('radialSegments')), Math.max(3, renderModel_i('tubularSegments'))); break;
    default: g = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
  const smooth = shape.type === 'crown' || renderModel_n('sharp') > 0 ? g : renderModel_smooth(g);
  smooth.deleteAttribute('uv');
  smooth.userData.shape = { ...shape };
  return smooth;
}

/** A flat ring between two radii, extruded along z: each side of a rectangle turned around the z axis on its own, so the rims stay sharp. */
function renderModel_crown(radius: number, inner: number, depth: number, segments: number): THREE.BufferGeometry {
  const profile = [[inner, -1], [radius, -1], [radius, 1], [inner, 1], [inner, -1]].map(([r, side]) => new THREE.Vector2(r, (side * depth) / 2));
  const sides = profile.slice(1).map((to, i) => new THREE.LatheGeometry([profile[i], to], segments));
  return mergeGeometries(sides).rotateX(Math.PI / 2);
}

/** Puts an object where a part says (position, rotation in degrees, scale). */
export function renderModel_place(object: THREE.Object3D, part: RenderModelPart): void {
  object.position.fromArray(part.position);
  object.rotation.set(...(part.rotation.map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]));
  object.scale.fromArray(part.scale);
}

/** Pulls a model's stretching parts out: `amount` 0 (as built) to 1 (all the way). Their lower end stays where it is. */
export function renderModel_stretch(object: THREE.Object3D, amount: number): void {
  object.traverse((o) => {
    const s = o.userData.stretch as { most: number; half: number; scale: number; rest: THREE.Vector3 } | undefined;
    if (!s) return;
    const times = 1 + (s.most - 1) * THREE.MathUtils.clamp(amount, 0, 1);
    o.scale.y = s.scale * times;
    o.position.set(0, s.half * (times - 1), 0).applyQuaternion(o.quaternion).add(s.rest);
  });
}

/** A new object for a fixed model key (null if the data has none). Local +Y is up, +Z facing; origin at its feet. */
export function renderModel_build(key: string, hue = 0): THREE.Group | null {
  const model = data[key];
  if (!model || key === 'astronaut') return null;
  const group = new THREE.Group();
  const renderModel_materialOf = (name: string) => renderModel_colorMaterial(model.colors[name], hue);
  model.parts.forEach((part, index) => {
    if (!part.shape) return;
    const mesh = new THREE.Mesh(renderModel_geometry(part.shape));
    mesh.name = part.name;
    renderModel_place(mesh, part);
    if (part.stretch) mesh.userData.stretch = { most: part.stretch, half: (mesh.scale.y * Number(part.shape.height ?? renderModel_SHAPES.box.height)) / 2, scale: mesh.scale.y, rest: mesh.position.clone() };
    renderModelPaint_paint(mesh, [part.color ?? Object.keys(model.colors)[0]], model.faces[part.name], renderModel_materialOf, model.triangles?.[part.name]);
    mesh.userData.edit = { model: key, path: part.name, part: index } satisfies RenderModelEdit;
    if (part.light) {
      mesh.userData.light = { key: part.light, on: mesh.material, off: part.off ? renderModel_materialOf(part.off) : null };
      mesh.userData.noShadowCast = true;
      const glow = model.colors[part.color ?? '']?.emissive; // lights that glow get a halo (shown while lit: renderLights)
      if (glow && part.shape.type === 'disc') {
        mesh.userData.halo = renderHalo_create(glow, Number(part.shape.radius ?? renderModel_SHAPES.disc.radius));
        mesh.add(mesh.userData.halo);
      }
    }
    group.add(mesh);
  });
  return group;
}

/** Places the named body parts of a code-built model (the astronaut) as its data says, and keeps that as their rest pose. */
export function renderModel_pose(key: string, nodes: Record<string, THREE.Object3D>): void {
  for (const part of data[key]?.parts ?? []) {
    const node = nodes[part.name];
    if (!node) continue;
    renderModel_place(node, part);
    node.userData.edit = { ...(node.userData.edit ?? {}), model: key, pose: part.name } satisfies RenderModelEdit;
  }
  for (const node of Object.values(nodes)) {
    node.userData.rest = { position: node.position.clone(), rotation: node.rotation.clone(), scale: node.scale.clone() };
  }
}

/** A box with its edges cut at 45° (chamfer = how much each edge loses); half 1 keeps its front (z ≥ 0), -1 its back. */
function renderModel_chamferedBox(width: number, height: number, depth: number, chamfer: number, half: number): THREE.BufferGeometry {
  const [w, h, d] = [width / 2, height / 2, depth / 2];
  const c = Math.min(chamfer, w, h, d);
  const points: THREE.Vector3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    points.push(new THREE.Vector3(x * (w - c), y * h, z * (d - c)));
    points.push(new THREE.Vector3(x * w, y * (h - c), z * (d - c)));
    points.push(new THREE.Vector3(x * (w - c), y * (h - c), z * d));
  }
  if (half > 0) for (const p of points) p.setZ(Math.max(p.z, 0));
  if (half < 0) for (const p of points) p.setZ(Math.min(p.z, 0));
  return new ConvexGeometry(points);
}
