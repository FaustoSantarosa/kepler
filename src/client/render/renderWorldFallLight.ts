// @file What lights the rain and snow each frame, gathered for renderWeatherFallLight: the sky's light at the viewer
// (dim at night and in caves, full in space), the sun, the bolts nearest the eye first, the chest lamps lit this frame.
import * as THREE from 'three';
import { renderActorLamp_ANGLE, renderActorLamp_INTENSITY, renderActorLamp_takeLit } from './renderActorLamp';
import { renderCaveView_open } from './renderCaveView';
import { renderQuality_on } from './renderQuality';
import { renderWeatherBolt_LIGHTS, renderWeatherBolt_LIT } from './renderWeatherBolt';
import { type RenderWeatherFallLightBolt, type RenderWeatherFallLightFrame, type RenderWeatherFallLightLamp, renderWeatherFallLight_CONFIG, renderWeatherFallLight_set } from './renderWeatherFallLight';

const frame: RenderWeatherFallLightFrame = { sky: new THREE.Color(), sunDir: new THREE.Vector3(), sunColor: new THREE.Color(), daylight: 1, bolts: [], lamps: [], rich: true };
const spots: THREE.SpotLight[] = [];
const lamps: RenderWeatherFallLightLamp[] = [];
const pool: RenderWeatherFallLightLamp[] = [];
const bolts: RenderWeatherFallLightBolt[] = [];
const WHITE = new THREE.Color(1, 1, 1);

/** Each frame, after the sky is lit (`daylight` at the viewer) and before drawing. `spaceShare`: 0 ground … 1 space. */
export function renderWorldFallLight_set(camera: THREE.Camera, sun: THREE.DirectionalLight, skyColor: THREE.Color, daylight: number, spaceShare: number, dt: number): void {
  const c = renderWeatherFallLight_CONFIG;
  const open = renderCaveView_open();
  const level = THREE.MathUtils.lerp(c.lightNight + (1 - c.lightNight) * daylight * open, 1, spaceShare);
  frame.sky.copy(WHITE).lerp(skyColor, c.lightSkyTint * (1 - spaceShare)).multiplyScalar(level);
  frame.sunDir.copy(sun.position).sub(sun.target.position).normalize();
  frame.sunColor.copy(sun.color);
  frame.daylight = daylight * open;
  const eye = camera.position;
  bolts.length = 0;
  for (let k = 0; k < renderWeatherBolt_LIT.count; k++) bolts.push(renderWeatherBolt_LIGHTS[k]);
  bolts.sort((a, b) => a.a.distanceToSquared(eye) - b.a.distanceToSquared(eye));
  frame.bolts = bolts;
  renderActorLamp_takeLit(spots);
  lamps.length = 0;
  for (const spot of spots) {
    const k = lamps.length;
    const lamp = pool[k] ?? (pool[k] = { at: new THREE.Vector3(), dir: new THREE.Vector3(), angle: renderActorLamp_ANGLE, strength: 0, red: false });
    spot.getWorldPosition(lamp.at);
    spot.target.getWorldPosition(lamp.dir).sub(lamp.at).normalize();
    lamp.strength = spot.intensity / renderActorLamp_INTENSITY;
    lamp.red = spot.color.g < 0.3; // its astronaut is hurt
    lamps.push(lamp);
  }
  lamps.sort((a, b) => a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye));
  frame.lamps = lamps;
  frame.rich = renderQuality_on('richFall');
  renderWeatherFallLight_set(frame, dt);
}
