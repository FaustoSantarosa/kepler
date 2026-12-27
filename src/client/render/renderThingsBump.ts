// @file A bump of a thing without an animated body: it lunges toward what blocked it (or back from what hit it) and returns, only as drawn: its glided position stays as it was.
import * as THREE from 'three';

/** Seconds a bump takes (astronauts: renderActor) and how far it lunges (world units). */
const SECONDS = 0.3;
const REACH = 0.3;

export interface RenderThingsBump {
  /** Direction from its facing (radians, + = left), and 0..1 through. */
  angle: number;
  time: number;
}

/** What it needs of an entry of renderThings. */
interface RenderThingsBumpEntry {
  object: THREE.Object3D;
  instanced: boolean;
  bump: RenderThingsBump | null;
  dirty: boolean;
}

/** Moves those bumping aside, lets `draw` draw them, and puts them back. */
export function renderThingsBump_around(entries: ReadonlyMap<number, RenderThingsBumpEntry>, dt: number, draw: () => void): void {
  const lunges: [RenderThingsBumpEntry, THREE.Vector3][] = [];
  for (const entry of entries.values()) {
    if (!entry.bump) continue;
    entry.dirty = true;
    entry.bump.time += dt / SECONDS;
    if (entry.bump.time >= 1 || !entry.instanced) {
      entry.bump = null;
      continue;
    }
    const reach = REACH * Math.sin(Math.PI * entry.bump.time);
    const offset = new THREE.Vector3(Math.sin(entry.bump.angle), 0, Math.cos(entry.bump.angle)).applyQuaternion(entry.object.quaternion).multiplyScalar(reach);
    entry.object.position.add(offset);
    lunges.push([entry, offset]);
  }
  draw();
  for (const entry of entries.values()) entry.dirty = false;
  for (const [entry, offset] of lunges) {
    entry.object.position.sub(offset);
    entry.object.updateMatrix();
    entry.dirty = true; // drawn back where it is next frame
  }
}
