// @file The 3D view's size: the window less a band kept at the bottom for the HUD (the view is not drawn under it).
import type * as THREE from 'three';

let bottom = 0;

/** Rows (CSS pixels) at the bottom the 3D view leaves to the HUD; the view resizes at once. */
export function renderViewport_setBottom(px: number): void {
  if (px === bottom) return;
  bottom = Math.max(0, Math.round(px));
  window.dispatchEvent(new Event('resize'));
}

/** The 3D view's height (CSS pixels). */
export function renderViewport_height(): number {
  return Math.max(1, window.innerHeight - bottom);
}

/** Keeps the renderer and camera at the view's size (now and on every resize). */
export function renderViewport_watch(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
  const renderViewport_fit = (): void => {
    renderer.setSize(window.innerWidth, renderViewport_height());
    camera.aspect = window.innerWidth / renderViewport_height();
    camera.updateProjectionMatrix();
  };
  renderViewport_fit();
  window.addEventListener('resize', renderViewport_fit);
}
