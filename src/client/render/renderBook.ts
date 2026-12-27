// @file Books (user 2026-12-27): a hardback of a few plain prisms standing slightly open, with a border, a hexagon outline on each cover and wide blocks on the spine; each people's and mission's own design, rolled from the run's seed and its group.
//
// Ranges in renderBook.config.json (parametric lab, `book`). Materials: 1 cover (the spine is a darker one), 2 border,
// hexagon and blocks, 3 pages. A few numbers vary; the hexagon and the prisms are in every book, so all read as books.
import * as THREE from 'three';
import bookConfig from './renderBook.config.json';
import { renderHalo_create } from './renderHalo';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_geometry, renderModel_material } from './renderModel';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';
import { renderVariation_reference } from './renderVariation';

/** Mixed into the run's seed, so a book's numbers are not another model's. */
const SALT = 0x5b00c;
/** From one group's seed to the next. */
const GROUP = 0x9e3779b1;
/** Thickness of a cover, and how far what lies on it stands out. */
const BOARD = 0.022;
const PROUD = 0.008;
/** Pages end this far inside the cover, and glow this much of the computation color (what a book knows is alive). */
const INSIDE = 0.025;
const PAGES_GLOW = 0x24103c;
/** How bright the spine is against the cover. */
const SPINE = 0.65;

/** Every parameter of a book, in a fixed order. */
export function renderBook_params(c = bookConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderBook_add = (key: string, r: number[], integer = true) => params.push({ key, min: r[0], max: r[1], integer });
  renderBook_add('size.height', c.size.height, false);
  renderBook_add('size.width', c.size.width); // % of the height
  renderBook_add('size.pages', c.size.pages, false); // each half
  renderBook_add('size.open', c.size.open); // degrees each cover
  renderBook_add('cover.border', c.cover.border); // % of the width
  renderBook_add('hexagon.radius', c.hexagon.radius); // % of the width
  renderBook_add('hexagon.ring', c.hexagon.ring); // its hole, % of its radius
  renderBook_add('spine.blocks', c.spine.blocks);
  renderBook_add('spine.share', c.spine.share); // % of the spine they cover, all together
  for (const [id, m] of Object.entries(c.materials)) for (const key of ['hue', 'sat', 'light'] as const) renderBook_add(`material${id}.${key}`, m[key]);
  return params;
}

const PARAMS = renderBook_params();
let seed = 1;

/** The run's seed of its books (renderAssets_set). */
export function renderBook_set(next: number): void {
  seed = next;
}

/** A new book (+y up, standing on y = 0, a cover toward +z) of a group's design. */
export function renderBook_build(group: number): THREE.Object3D {
  return renderBook_fromValues(renderVariation_reference(PARAMS, seed ^ SALT ^ Math.imul(group + 1, GROUP)));
}

/** A book from its values (keys of renderBook_params). */
export function renderBook_fromValues(v: RenderVariationValues): THREE.Object3D {
  const renderBook_color = (id: number, bright = 1) => new THREE.Color().setHSL(v[`material${id}.hue`] / 360, v[`material${id}.sat`] / 100, (v[`material${id}.light`] / 100) * bright).getHex();
  const [cover, spine, trim] = [renderBook_color(1), renderBook_color(1, SPINE), renderBook_color(2)].map((color) => renderModel_material(color));
  const paper = renderModel_material(renderBook_color(3), { emissive: PAGES_GLOW });
  const height = v['size.height'];
  const width = (height * v['size.width']) / 100;
  const pages = v['size.pages'];
  const border = (width * v['cover.border']) / 100;
  const radius = (width * v['hexagon.radius']) / 100;
  const book = new THREE.Group();
  book.name = 'book';
  const renderBook_add = (to: THREE.Object3D, name: string, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    to.add(mesh);
  };
  const renderBook_box = (w: number, h: number, d: number) => renderModel_geometry({ type: 'box', width: w, height: h, depth: d, sharp: 1 });
  const thick = 2 * (pages + BOARD);
  const hinge = -width / 2;
  renderBook_add(book, 'spine', renderBook_box(0.05, height, thick), spine, hinge - 0.02, height / 2, 0);
  const blocks = v['spine.blocks'];
  const block = (height * v['spine.share']) / 100 / blocks;
  for (let i = 0; i < blocks; i++) renderBook_add(book, `block${i + 1}`, renderBook_box(0.07, block, thick + 0.02), trim, hinge - 0.02, (height * (i + 0.5)) / blocks, 0);
  for (const side of [1, -1]) {
    const half = new THREE.Group(); // turns about the hinge: its +x along the cover, +z out of the book
    half.name = side > 0 ? 'front' : 'back';
    half.position.set(hinge, 0, side * (pages + BOARD / 2));
    half.rotation.y = -side * THREE.MathUtils.degToRad(v['size.open']);
    book.add(half);
    renderBook_add(half, 'border', renderBook_box(width, height, BOARD), trim, width / 2, height / 2, 0);
    renderBook_add(half, 'cover', renderBook_box(width - 2 * border, height - 2 * border, PROUD), cover, width / 2, height / 2, side * (BOARD / 2 + PROUD / 4));
    const hexagon = renderModel_geometry({ type: 'crown', radius, inner: (radius * v['hexagon.ring']) / 100, depth: PROUD * 2, segments: 6 });
    renderBook_add(half, 'hexagon', hexagon, trim, width / 2, height / 2, side * (BOARD / 2 + PROUD));
    renderBook_add(half, 'pages', renderBook_box(width - 2 * INSIDE, height - 2 * INSIDE, pages), paper, width / 2 - INSIDE / 2, height / 2, -side * ((BOARD + pages) / 2));
  }
  const halo = renderHalo_create(renderLightColors_MEANING.computation.glow, 0.3);
  halo.position.set(0, height / 2, 0);
  book.add(halo);
  return book;
}
