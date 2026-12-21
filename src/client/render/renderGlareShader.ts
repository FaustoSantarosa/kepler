// @file The sun glare's shader: one flat quad per shape, placed straight on the screen, its shape drawn from a few numbers (disc, polygon, star, rays).
import * as THREE from 'three';

/** The shapes, in the order the shader numbers them. */
export const renderGlareShader_SHAPES = ['disc', 'polygon', 'star', 'rays'] as const;

const VERTEX = /* glsl */ `
/** Middle on the screen (-1…1), half size (-1…1 units, x and y). */
attribute vec4 aPlace;
/** Shape number, sides, width, softness. */
attribute vec4 aShape;
/** Color (screen values) and opacity. */
attribute vec4 aLight;
/** Turn (radians), add (0 covers … 1 only adds light), fringe. */
attribute vec3 aMore;
varying vec2 vPoint;
varying vec4 vShape;
varying vec4 vLight;
varying vec2 vMore;
void main() {
  // Room for the color fringe, which reaches past the shape's edge.
  vPoint = position.xy / (1.0 - aMore.z);
  vShape = aShape;
  vLight = aLight;
  vMore = aMore.yz;
  float c = cos(aMore.x);
  float s = sin(aMore.x);
  vec2 turned = vec2(vPoint.x * c - vPoint.y * s, vPoint.x * s + vPoint.y * c);
  gl_Position = vec4(aPlace.xy + turned * aPlace.zw, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
#define TURN 6.2831853
varying vec2 vPoint;
varying vec4 vShape;
varying vec4 vLight;
varying vec2 vMore;

float renderGlare_hash(float n) {
  return fract(sin(n * 127.1 + 3.7) * 43758.5453);
}

/** 0…1 at p (the shape's radius is 1). */
float renderGlare_shape(vec2 p) {
  float r = length(p);
  float sides = max(1.0, vShape.y);
  float width = vShape.z;
  float soft = max(vShape.w, 0.01);
  float angle = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float wedge = TURN / sides;
  if (vShape.x < 1.5) {
    // Disc or polygon (corners at 1): filled, or only an outline when it has a width.
    float d = r;
    if (vShape.x > 0.5 && sides > 2.5) d = r * cos(mod(angle, wedge) - wedge * 0.5) / cos(wedge * 0.5);
    float inside = width > 0.0 ? 1.0 - abs(d - 1.0 + width) / width : 1.0 - d;
    float v = clamp(inside / soft, 0.0, 1.0);
    return v * v * (width > 0.0 ? 3.0 - 2.0 * v : 1.0);
  }
  if (vShape.x < 2.5) {
    // Star: thin spikes, narrowing to a point.
    float fold = mod(angle + wedge * 0.5, wedge) - wedge * 0.5;
    float along = r * cos(fold);
    if (along <= 0.0 || along >= 1.0) return 0.0;
    float across = abs(r * sin(fold)) / max(width * (1.0 - along), 0.0001);
    return clamp((1.0 - across) / soft, 0.0, 1.0) * (1.0 - along);
  }
  // Rays: one per wedge, each its own length and brightness.
  float turns = (angle / TURN + 0.5) * sides;
  float ray = floor(turns);
  float reach = 0.4 + 0.6 * renderGlare_hash(ray);
  float across = abs(fract(turns) - 0.5) * 2.0 / max(width, 0.01);
  float fade = clamp(1.0 - r / reach, 0.0, 1.0);
  return clamp((1.0 - across) / soft, 0.0, 1.0) * fade * fade * (0.4 + 0.6 * renderGlare_hash(ray + 51.0));
}

void main() {
  float fringe = vMore.y;
  vec3 shape = vec3(renderGlare_shape(vPoint));
  // Red spreads a little farther than blue, as light split by glass.
  if (fringe > 0.0) shape = vec3(renderGlare_shape(vPoint * (1.0 - fringe)), shape.g, renderGlare_shape(vPoint * (1.0 + fringe)));
  shape *= vLight.a;
  if (max(shape.r, max(shape.g, shape.b)) <= 0.0) discard;
  // A grain under one color step, so wide faint fades show no bands.
  float grain = (renderGlare_hash(dot(gl_FragCoord.xy, vec2(0.7548, 0.5698))) - 0.5) / 255.0;
  gl_FragColor = vec4(max(vLight.rgb * shape + grain, 0.0), shape.g * (1.0 - vMore.x));
}
`;

/** Drawn over everything: no depth. Colors come multiplied by their opacity, so one blend both covers and adds light. */
export function renderGlareShader_material(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
}
