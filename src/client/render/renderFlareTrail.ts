// @file The flare's trail: a ribbon of light along the spiral it climbed, thin at the backpack and wide at the flare, soft at its edges like the chest lamp's cone.
//
// The whole path is worked out on the graphics card from a few numbers, so nothing is rebuilt while it grows. Once the
// flare is up, the trail stretches along the vertical from the flare's middle and sinks with it.
import * as THREE from 'three';

const PIECES = 96;

/** What the trail is drawn from (planet frame, world units). */
export interface RenderFlareTrailShape {
  start: THREE.Vector3;
  /** Up at the start (unit), and two directions across it. */
  axis: THREE.Vector3;
  sideA: THREE.Vector3;
  sideB: THREE.Vector3;
  height: number;
  radius: number;
  turns: number;
  /** How much of the path the flare has climbed (0..1), how far it has sunk since, how much longer the trail is than the path. */
  head: number;
  sink: number;
  stretch: number;
}

/** Where on the spiral the flare is at `head` (its sinking included). The shader does the same. */
export function renderFlareTrail_at(shape: RenderFlareTrailShape, out: THREE.Vector3): THREE.Vector3 {
  const { start, axis, sideA, sideB, height, radius, turns, head, sink } = shape;
  const angle = head * turns * Math.PI * 2;
  return out.copy(start).addScaledVector(axis, height * head - sink).addScaledVector(sideA, Math.cos(angle) * radius * head).addScaledVector(sideB, Math.sin(angle) * radius * head);
}

export function renderFlareTrail_create(color: THREE.ColorRepresentation): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= PIECES; i++) {
    positions.push(i / PIECES, -1, 0, i / PIECES, 1, 0);
    if (i < PIECES) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); // x: along the trail, y: across it
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uThin: { value: 0 }, uThick: { value: 0 },
      uStart: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, 1, 0) }, uSideA: { value: new THREE.Vector3(1, 0, 0) }, uSideB: { value: new THREE.Vector3(0, 0, 1) },
      uHeight: { value: 1 }, uRadius: { value: 0 }, uTurns: { value: 1 }, uHead: { value: 0 }, uSink: { value: 0 }, uStretch: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uStart, uAxis, uSideA, uSideB;
      uniform float uHeight, uRadius, uTurns, uHead, uSink, uStretch, uThin, uThick;
      varying float vAlong;
      varying float vAcross;
      vec3 flarePath(float s) {
        float angle = s * uTurns * 6.2831853;
        return uStart + uAxis * uHeight * s + (uSideA * cos(angle) + uSideB * sin(angle)) * uRadius * s;
      }
      vec3 flareTrail(float along) {
        vec3 flare = flarePath(uHead);
        vec3 from = flarePath(along * uHead) - flare;
        from += uAxis * dot(from, uAxis) * (uStretch - 1.0);
        return flare - uAxis * uSink + from;
      }
      void main() {
        vAlong = position.x;
        vAcross = position.y;
        vec3 here = (modelViewMatrix * vec4(flareTrail(position.x), 1.0)).xyz;
        vec3 before = (modelViewMatrix * vec4(flareTrail(position.x - 0.01), 1.0)).xyz;
        vec3 after = (modelViewMatrix * vec4(flareTrail(position.x + 0.01), 1.0)).xyz;
        vec3 across = cross(after - before, -here);
        across /= max(1e-6, length(across));
        here += across * position.y * 0.5 * mix(uThin, uThick, position.x);
        gl_Position = projectionMatrix * vec4(here, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlong;
      varying float vAcross;
      void main() {
        float edge = 1.0 - vAcross * vAcross;
        gl_FragColor = vec4(uColor * uOpacity * edge * edge * mix(0.25, 1.0, vAlong), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const trail = new THREE.Mesh(geometry, material);
  trail.name = 'flareTrail';
  trail.frustumCulled = false; // its place is only known to the shader
  trail.raycast = () => {};
  trail.userData.noBounds = trail.userData.noShadowCast = true;
  return trail;
}

export function renderFlareTrail_set(trail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, shape: RenderFlareTrailShape, opacity: number, thin: number, thick: number): void {
  const u = trail.material.uniforms;
  trail.visible = opacity > 0.002 && shape.head > 0;
  u.uOpacity.value = opacity;
  [u.uThin.value, u.uThick.value] = [thin, thick];
  (u.uStart.value as THREE.Vector3).copy(shape.start);
  (u.uAxis.value as THREE.Vector3).copy(shape.axis);
  (u.uSideA.value as THREE.Vector3).copy(shape.sideA);
  (u.uSideB.value as THREE.Vector3).copy(shape.sideB);
  [u.uHeight.value, u.uRadius.value, u.uTurns.value] = [shape.height, shape.radius, shape.turns];
  [u.uHead.value, u.uSink.value, u.uStretch.value] = [shape.head, shape.sink, shape.stretch];
}
