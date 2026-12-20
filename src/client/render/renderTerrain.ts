// @file The planet's ground drawn from the grid: one vertex per cell, the icosphere's triangles, colors per material and height.
import * as THREE from 'three';

export interface RenderTerrainInput {
  radius: number;
  zUnitSize: number;
  positions: Int32Array;
  positionScale: number;
  triangles: Uint32Array;
  ground: Int16Array;
  material: Uint8Array;
  /** Colors per material id (0xRRGGBB). Missing ids use the first. */
  palette: number[];
  /** Water surface height in z units, or null for no sea. */
  seaLevel: number | null;
  /** Ceiling layers above (cloud tops), drawn as a faint shell; null = none. */
  cloudLevel: number | null;
  /** Optional per cell [r, g, b, amount 0..1]: a color mixed into the ground (grass over it). */
  tint?: Float32Array;
}

/** Unit vector of a cell (float, for drawing). */
export function renderTerrain_cellDirection(input: Pick<RenderTerrainInput, 'positions' | 'positionScale'>, cell: number): THREE.Vector3 {
  const p = input.positions;
  return new THREE.Vector3(p[cell * 3], p[cell * 3 + 1], p[cell * 3 + 2]).divideScalar(input.positionScale).normalize();
}

export function renderTerrain_build(input: RenderTerrainInput): THREE.Group {
  const group = new THREE.Group();
  const cellCount = input.ground.length;
  const vertices = new Float32Array(cellCount * 3);
  const colors = new Float32Array(cellCount * 3);
  const color = new THREE.Color();
  for (let c = 0; c < cellCount; c++) {
    const dir = renderTerrain_cellDirection(input, c);
    const r = input.radius + input.ground[c] * input.zUnitSize;
    vertices.set([dir.x * r, dir.y * r, dir.z * r], c * 3);
    color.setHex(input.palette[input.material[c]] ?? input.palette[0]);
    const tint = input.tint;
    if (tint && tint[c * 4 + 3] > 0) color.lerp(new THREE.Color(tint[c * 4], tint[c * 4 + 1], tint[c * 4 + 2]), tint[c * 4 + 3]);
    const shade = 0.85 + Math.min(0.3, Math.max(-0.3, input.ground[c] / 400));
    colors.set([color.r * shade, color.g * shade, color.b * shade], c * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(input.triangles, 1));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.castShadow = true; // hills shade valleys, and the planet itself makes night
  ground.receiveShadow = true;
  group.add(ground);

  if (input.seaLevel !== null) {
    const sea = new THREE.Mesh(
      new THREE.IcosahedronGeometry(input.radius + input.seaLevel * input.zUnitSize, 5),
      new THREE.MeshStandardMaterial({ color: 0x2a6fb0, transparent: true, opacity: 0.55, roughness: 0.3, depthWrite: false }),
    );
    sea.renderOrder = 2;
    sea.receiveShadow = true;
    group.add(sea);
  }
  if (input.cloudLevel !== null) {
    const clouds = new THREE.Mesh(
      new THREE.IcosahedronGeometry(input.radius + input.cloudLevel * input.zUnitSize, 3),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false }),
    );
    group.add(clouds);
  }
  return group;
}
