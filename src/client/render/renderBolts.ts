// @file A weapon's light in the air (gameWeapons, gameImmortal): a blaster's beam, straight and red, and magic, an arc of sparks between whoever does it and whom it reaches; each for a moment, following both.
//
// Started by the frame's actions (`shot`, `magic`: `angle` = the id of whom it reaches). The beams are kept and used again.
import * as THREE from 'three';
import { renderHalo_create } from './renderHalo';
import type { RenderRobotBeam } from './renderRobotBeam';
import { renderRobotBeam_draw, renderRobotBeam_ray } from './renderRobotBeam';

/** Seconds each lasts, and how wide a beam is (world units). */
const SHOT = 0.22;
const MAGIC = 0.7;
const WIDTH = 0.035;
/** Sparks of an arc, how high it goes (part of its length), and their color. */
const SPARKS = 7;
const HIGH = 0.45;
const SPARK = 0xff9be8;
/** Where on each it starts and ends, over their feet. */
const CHEST = 0.6;

interface RenderBoltsBolt {
  from: number;
  to: number;
  age: number;
  beam: RenderRobotBeam | null;
  sparks: THREE.Sprite[];
}

const flying: RenderBoltsBolt[] = [];
const spare: { beams: RenderRobotBeam[]; sparks: THREE.Sprite[][] } = { beams: [], sparks: [] };
const start = new THREE.Vector3();
const end = new THREE.Vector3();
const up = new THREE.Vector3();

/** Takes the actions that are its own. True: nothing else plays this one. */
export function renderBolts_play(frame: THREE.Object3D, from: number, action: string, to: number): boolean {
  if (action !== 'shot' && action !== 'magic') return false;
  const bolt: RenderBoltsBolt = { from, to, age: 0, beam: null, sparks: [] };
  if (action === 'shot') bolt.beam = spare.beams.pop() ?? renderRobotBeam_ray(frame, WIDTH);
  else {
    bolt.sparks = spare.sparks.pop() ?? Array.from({ length: SPARKS }, (_, i) => renderHalo_create(SPARK, 0.03 + 0.012 * (i % 3)));
    frame.add(...bolt.sparks);
  }
  flying.push(bolt);
  return true;
}

/** Each frame, after the things moved. `get`: a thing's object (its place is in `frame`). */
export function renderBolts_update(frame: THREE.Object3D, get: (id: number) => THREE.Object3D | undefined, dt: number): void {
  for (let i = flying.length - 1; i >= 0; i--) {
    const bolt = flying[i];
    const [a, b] = [get(bolt.from), get(bolt.to)];
    bolt.age += dt;
    const share = bolt.age / (bolt.beam ? SHOT : MAGIC);
    const on = share < 1 && !!a && !!b;
    if (on) {
      renderBolts_chest(start, a);
      renderBolts_chest(end, b);
      if (bolt.beam) renderRobotBeam_draw(frame, bolt.beam, frame.localToWorld(start.clone()), frame.localToWorld(end.clone()), bolt.age, true);
      else renderBolts_arc(bolt.sparks, share);
      continue;
    }
    if (bolt.beam) {
      renderRobotBeam_draw(frame, bolt.beam, start, end, 0, false);
      spare.beams.push(bolt.beam);
    } else {
      frame.remove(...bolt.sparks);
      spare.sparks.push(bolt.sparks);
    }
    flying.splice(i, 1);
  }
}

function renderBolts_chest(at: THREE.Vector3, object: THREE.Object3D): void {
  at.set(0, CHEST, 0).applyQuaternion(object.quaternion).add(object.position);
}

/** The sparks run one behind another along the arc. */
function renderBolts_arc(sparks: THREE.Sprite[], share: number): void {
  const length = start.distanceTo(end);
  up.copy(start).add(end).normalize();
  sparks.forEach((spark, i) => {
    const t = share * 1.6 - (i / SPARKS) * 0.6;
    spark.visible = t > 0 && t < 1;
    spark.position.lerpVectors(start, end, Math.min(1, Math.max(0, t))).addScaledVector(up, 4 * t * (1 - t) * length * HIGH);
  });
}
