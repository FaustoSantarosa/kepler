// @file A turntable of thing shapes side by side (used by the biota lab): plain data in, its own small Three.js scene.
import * as THREE from 'three';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';

export interface RenderLineupItem {
  typeKey: string;
  look?: RenderShapesLook;
}

let renderer: THREE.WebGLRenderer | null = null;
let scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
let group = new THREE.Group();

/** Draws the items in rows of `perRow`, turning slowly. Call again to replace them. */
export function renderLineup_show(container: HTMLElement, items: RenderLineupItem[], perRow = 6): void {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    container.append(renderer.domElement);
    scene.background = new THREE.Color(0x0b1026);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x303040, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 5, 4);
    scene.add(sun);
    const renderLineup_loop = (): void => {
      if (!renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
        renderer.setSize(w, h, false);
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      }
      for (const child of group.children) child.rotation.y += 0.01;
      renderer.render(scene, camera);
      requestAnimationFrame(renderLineup_loop);
    };
    requestAnimationFrame(renderLineup_loop);
  }
  scene.remove(group);
  group = new THREE.Group();
  const spacing = 1.6;
  items.forEach((item, i) => {
    const object = renderShapes_build(item.typeKey, item.look);
    object.position.set((i % perRow) * spacing, 0, -Math.floor(i / perRow) * spacing);
    group.add(object);
  });
  const rows = Math.ceil(items.length / perRow);
  group.position.x = -((Math.min(items.length, perRow) - 1) * spacing) / 2;
  group.position.z = ((rows - 1) * spacing) / 2;
  scene.add(group);
  camera.position.set(0, 2.2 + rows * 0.8, 3 + rows * 1.4);
  camera.lookAt(0, 0.3, 0);
}
