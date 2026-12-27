// @file Sends the start of a buffer to the graphics card: for meshes with room for many instances of which few are drawn.
import type * as THREE from 'three';

/**
 * After writing `count` instances: only those are sent, not the whole buffer. Buffers written often must also be made
 * with DynamicDrawUsage, or the driver waits for the card to finish drawing from them (decision 0053).
 */
export function renderUpload_first(count: number, ...attributes: (THREE.BufferAttribute | null)[]): void {
  if (count <= 0) return;
  for (const attribute of attributes) {
    if (!attribute) continue;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
