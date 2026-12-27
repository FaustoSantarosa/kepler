// @file The entered CB's own kinds of things (decisions 0036, 0090): each lying rock, tree, fruit… is drawn as one of its CB's kinds, picked by its id; one instanced batch per kind.
//
// Kinds come from the game (gameRock, gameFlora: whole numbers); renderRocks and renderFlora turn one into a mesh. Drawn
// keys are `<role>~<kind index>`; the role is the thing's type key.
import * as THREE from 'three';
import type { RenderFloraKind } from './renderFlora';
import { renderFlora_build } from './renderFlora';
import type { RenderRocksKind } from './renderRocks';
import { renderRocks_build } from './renderRocks';

export type RenderKindsKind = RenderRocksKind | RenderFloraKind;

/** What rocks are made of when nothing says it (gameMaterials_PLAIN). */
const PLAIN = 'iron';

let kinds: RenderKindsKind[] = [];
/** The indexes of a role's kinds, all of them and by material (`<role>`, `<role>|<material>`). */
let byRole = new Map<string, number[]>();
let sizes = new Map<string, { height: number; footprint: number }>();

/** The entered CB's kinds. Call before the things are drawn (new batches per scene). */
export function renderKinds_set(next: readonly RenderKindsKind[] | undefined): void {
  kinds = [...(next ?? [])];
  byRole = new Map();
  sizes = new Map();
  kinds.forEach((kind, i) => {
    for (const key of [kind.role, `${kind.role}|${kind.material}`]) byRole.set(key, [...(byRole.get(key) ?? []), i]);
  });
}

/** The key a thing is drawn under: one of its CB's kinds, else its own type key. */
export function renderKinds_key(typeKey: string, id: number, material = PLAIN): string {
  const list = byRole.get(`${typeKey}|${material}`) ?? byRole.get(`${typeKey}|${PLAIN}`) ?? byRole.get(typeKey);
  if (!list) return typeKey;
  const pick = Math.imul(id ^ (id >>> 7), 0x9e3779b1) >>> 0;
  return `${typeKey}~${list[pick % list.length]}`;
}

/** Whether a drawn key is a kind's. */
export function renderKinds_is(key: string): boolean {
  return key.includes('~');
}

/** A kind's mesh, by its drawn key or by the kind itself. Origin at its feet. */
export function renderKinds_build(key: string | RenderKindsKind): THREE.Group {
  const kind = typeof key === 'string' ? kinds[Number(key.split('~')[1])] : key;
  if (!kind) return new THREE.Group();
  return 'plan' in kind ? renderFlora_build(kind) : renderRocks_build(kind);
}

/** How tall and how far sideways the biggest of a role's kinds here is (world units); null: not a role with kinds. */
export function renderKinds_size(role: string): { height: number; footprint: number } | null {
  const list = byRole.get(role);
  if (!list) return null;
  let size = sizes.get(role);
  if (size) return size;
  size = { height: 0, footprint: 0 };
  for (const i of list) {
    const box = new THREE.Box3().setFromObject(renderKinds_build(kinds[i]));
    if (box.isEmpty()) continue;
    size.height = Math.max(size.height, box.max.y);
    size.footprint = Math.max(size.footprint, -box.min.x, box.max.x, -box.min.z, box.max.z);
  }
  sizes.set(role, size);
  return size;
}
