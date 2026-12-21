// @file Adaptive resolution: draws fewer pixels while frames are slow (weak GPU), more again when they are fast.
import type * as THREE from 'three';

/** Resolution scales tried when frames are slow (weak GPU), from full down. */
const SCALES = [1, 0.85, 0.7, 0.55];
let scaleStep = 0;
let slowSeconds = 0;
let fastSeconds = 0;

/** The resolution scale now (1 = full; lower when the computer is slow). */
export function renderResolution_scale(): number {
  return SCALES[scaleStep];
}

/** The pixel ratio to draw at now (the device's, at most 2, times the scale). */
export function renderResolution_pixelRatio(): number {
  return Math.min(window.devicePixelRatio, 2) * SCALES[scaleStep];
}

/**
 * Each frame: under ~40 fps for 1.5 s draws fewer pixels; over ~55 fps for 4 s tries more again.
 * Pixels (fill rate) are what weak GPUs run out of first. Very long frames (hidden tab, a pause) are not a measure.
 */
export function renderResolution_adapt(renderer: THREE.WebGLRenderer, dt: number): void {
  if (dt <= 0 || dt >= 0.1) return;
  if (dt > 1 / 40) {
    slowSeconds += dt;
    fastSeconds = 0;
  } else if (dt < 1 / 55) {
    fastSeconds += dt;
    slowSeconds = 0;
  }
  const before = scaleStep;
  if (slowSeconds > 1.5 && scaleStep < SCALES.length - 1) scaleStep++;
  else if (fastSeconds > 4 && scaleStep > 0) scaleStep--;
  if (scaleStep === before) return;
  slowSeconds = fastSeconds = 0;
  renderer.setPixelRatio(renderResolution_pixelRatio());
}
