// @file A complex biota's spines as links in space: grown from the end with the single opening toward the many, bent by neck, head and tail, fanned out on a cone (or side by side), with each link's radii.
//
// Lengths are in body lengths (the links between neck and anus = 1). `f` always points toward the mouth, `u` to the back
// (away from the belly), `s` sideways; at pitch 0 they are +Z, +Y and +X.
import * as THREE from 'three';
import { renderVariation_rand } from './renderVariation';

/** What this needs of a body plan (client/game lifeBiotaPlan gives it). */
export interface RenderBiotaSpinePlan {
  values: Record<string, number>;
  spines: number[];
  shared: number;
  manyMouths: boolean;
  sets: { spine: number; link: number; part: number }[][];
  locomotion: 'rooted' | 'terrestrial' | 'free';
  contact: 'spine' | 'limbs' | 'nothing';
  /** Longest side, in hundredths of a unit; the size of its sensors, %. */
  size: number;
  sensorScale: number;
  /** Limb sets that can hold things, and how many of those limbs it works with. */
  toolSets: number[];
  operative: number;
  /** How far from its middle it can grab and eat, in hundredths of a unit. */
  range: number;
  /** What it excretes and how strongly (%). */
  waste: { kind: 'solid' | 'liquid' | 'gas' | 'laser'; material: string; power: number };
  intelligence: 1 | 2 | 3;
  /** What of it glows (renderBiotaGlow) and in which color; null = nothing. */
  glow: { hue: number; sat: number; light: number; strength: number; parts: readonly string[] } | null;
}

export interface RenderBiotaSpineLink {
  kind: 'snout' | 'mouth' | 'neck' | 'body' | 'anus' | 'tail';
  /** Mouth-side and anus-side ends. */
  a: THREE.Vector3;
  b: THREE.Vector3;
  f: THREE.Vector3;
  u: THREE.Vector3;
  s: THREE.Vector3;
  ra: number;
  rb: number;
  form: number;
  color: number;
}

/** One spine: its links from mouth to anus then tail, and its snout (from the mouth outward). Shared links are the same objects. */
export interface RenderBiotaSpineLine {
  links: RenderBiotaSpineLink[];
  snout: RenderBiotaSpineLink[];
}

const RAD = Math.PI / 180;

export function renderBiotaSpine_build(plan: RenderBiotaSpinePlan): RenderBiotaSpineLine[] {
  const v = plan.values;
  const n = plan.spines.length;
  const rand = renderVariation_rand(v['vary.seed'] * 7919);
  const pitch = v['axis.pitch'] * RAD;
  const axis = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const back = new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch));
  const right = new THREE.Vector3(1, 0, 0);
  const nominal = v['spine.links'] - 1 - Math.min(v['neck.links'], v['spine.links'] - 2);
  const lines: RenderBiotaSpineLine[] = [];
  let hub: RenderBiotaSpineLink[] = [];
  let hubEnd = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    const count = plan.spines[i];
    const renderBiotaSpine_vary = (): number => 1 + ((rand() * 2 - 1) * (n > 1 ? v['vary.spines'] : 0)) / 100;
    const stretch = renderBiotaSpine_vary();
    // Where this spine leans away from the axis.
    const share = v['fan.flat'] ? (n > 1 ? (2 * i) / (n - 1) - 1 : 0) : 1;
    const around = v['fan.flat'] ? Math.PI / 2 : (i / n) * Math.PI * 2 + (renderBiotaSpine_vary() - 1) * 2;
    const out = back.clone().multiplyScalar(Math.cos(around)).addScaledVector(right, Math.sin(around));
    const turnAxis = new THREE.Vector3().crossVectors(axis, out).normalize();
    const open = v['fan.open'] * RAD * share * renderBiotaSpine_vary();
    const own = count - plan.shared;

    const renderBiotaSpine_link = (j: number, cursor: THREE.Vector3): RenderBiotaSpineLink => {
      const neck = Math.min(v['neck.links'], count - 2);
      const isShared = n === 1 || (plan.manyMouths ? j >= count - plan.shared : j < plan.shared);
      // How far along its own part (0 at the hub … 1 at its opening).
      const step = isShared ? 0 : plan.manyMouths ? (count - plan.shared - j) / own : (j - plan.shared + 1) / own;
      const body = count - 1 - neck;
      const t0 = (j - 1 - neck) / body;
      const girth = (v['spine.girth'] / 200) * (isShared ? 1 : v['fan.girth'] / 100);
      const front = v['spine.front'] / 100;
      const rear = v['spine.rear'] / 100;
      const renderBiotaSpine_r = (t: number): number => girth * Math.max(0.08, front * (1 - t) * (1 - 2 * t) + 4 * t * (1 - t) + rear * t * (2 * t - 1));
      let kind: RenderBiotaSpineLink['kind'] = 'body';
      let bend = v['spine.arch'] * (0.5 - (t0 + 0.5 / body));
      let length = 1 / nominal;
      let [ra, rb] = [renderBiotaSpine_r(t0), renderBiotaSpine_r(t0 + 1 / body)];
      let [form, color] = [v['spine.form'], 0];
      if (j === 0) {
        kind = 'mouth';
        bend = v['head.bend'];
        ra = rb = (girth * v['head.size']) / 100;
        length = (2 * ra * v['head.length']) / 100;
        [form, color] = [v['head.form'], v['head.color']];
      } else if (j <= neck) {
        kind = 'neck';
        bend = v['neck.bend'];
        length = v['neck.length'] / 100 / neck;
        const thin = v['neck.girth'] / 100;
        ra = girth * front * (thin + (1 - thin) * 0.55 * ((j - 1) / neck) ** 2);
        rb = girth * front * (thin + (1 - thin) * 0.55 * (j / neck) ** 2);
      } else if (j === count - 1) {
        kind = 'anus';
        const size = v['vent.size'] / 100;
        ra *= size;
        rb *= size;
        length *= v['vent.length'] / 100;
        [form, color] = [v['vent.form'], v['vent.color']];
      }
      const wave = kind === 'body' || kind === 'anus' ? v['spine.wave'] * Math.sin(j * 1.25) : 0;
      const turn = new THREE.Quaternion().setFromAxisAngle(turnAxis, isShared ? 0 : open + v['fan.bend'] * RAD * step * Math.sign(share || 1) * (n > 1 ? 1 : 0));
      const link = renderBiotaSpine_frame(kind, pitch + bend * RAD, wave * RAD, turn);
      link.ra = ra;
      link.rb = rb;
      link.form = form;
      link.color = color;
      renderBiotaSpine_put(link, cursor, isShared ? length : length * stretch, plan.manyMouths ? 1 : -1);
      return link;
    };

    const links: RenderBiotaSpineLink[] = new Array(count);
    let cursor = i === 0 ? new THREE.Vector3() : hubEnd.clone();
    const order = Array.from({ length: count }, (_, k) => (plan.manyMouths ? count - 1 - k : k));
    order.forEach((j, k) => {
      const common = n === 1 || k < plan.shared;
      links[j] = common && i > 0 ? hub[k] : renderBiotaSpine_link(j, cursor);
      if (common && i > 0) return;
      cursor = (plan.manyMouths ? links[j].a : links[j].b).clone();
      if (common && k === Math.min(count, plan.shared) - 1) hubEnd = cursor.clone();
    });
    if (i === 0) hub = order.slice(0, plan.shared).map((j) => links[j]);
    // Each of many tails goes on the way its own anus points.
    const tailTurn = new THREE.Quaternion();
    if (n > 1 && !plan.manyMouths) tailTurn.setFromUnitVectors(axis, links[count - 1].f);
    const tail = i > 0 && plan.manyMouths ? [] : renderBiotaSpine_tail(v, links[count - 1], pitch, tailTurn);
    const snout = i > 0 && !plan.manyMouths ? [] : renderBiotaSpine_snout(v, links[0]);
    lines.push({ links: [...links, ...tail], snout });
  }
  return lines;
}

function renderBiotaSpine_frame(kind: RenderBiotaSpineLink['kind'], pitch: number, yaw: number, turn: THREE.Quaternion): RenderBiotaSpineLink {
  const [sp, cp, sy, cy] = [Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw)];
  const f = new THREE.Vector3(sy * cp, sp, cy * cp).applyQuaternion(turn);
  const u = new THREE.Vector3(-sy * sp, cp, -cy * sp).applyQuaternion(turn);
  return { kind, a: new THREE.Vector3(), b: new THREE.Vector3(), f, u, s: new THREE.Vector3().crossVectors(u, f), ra: 0, rb: 0, form: 0, color: 0 };
}

/** Places a link at the growing end: `way` 1 grows toward the mouth, -1 toward the anus. */
function renderBiotaSpine_put(link: RenderBiotaSpineLink, cursor: THREE.Vector3, length: number, way: number): void {
  const far = cursor.clone().addScaledVector(link.f, length * way);
  link.a.copy(way > 0 ? far : cursor);
  link.b.copy(way > 0 ? cursor : far);
}

/** Links past the anus: they rise by `tail.lift` and curl more and more. */
function renderBiotaSpine_tail(v: Record<string, number>, anus: RenderBiotaSpineLink, pitch: number, turn: THREE.Quaternion): RenderBiotaSpineLink[] {
  const count = v['tail.links'];
  const out: RenderBiotaSpineLink[] = [];
  let cursor = anus.b.clone();
  const base = (v['spine.girth'] / 200) * (v['tail.girth'] / 100);
  for (let k = 0; k < count; k++) {
    const bend = v['tail.lift'] + (v['tail.curl'] * k) / count;
    const link = renderBiotaSpine_frame('tail', pitch - bend * RAD, v['spine.wave'] * RAD * Math.sin((v['spine.links'] + k) * 1.25), turn);
    const taper = v['tail.taper'] / 100;
    link.ra = base * (1 + ((taper - 1) * k) / count);
    link.rb = base * (1 + ((taper - 1) * (k + 1)) / count);
    link.form = v['tail.form'];
    link.color = v['tail.color'];
    renderBiotaSpine_put(link, cursor, v['tail.length'] / 100 / count, -1);
    cursor = link.b.clone();
    out.push(link);
  }
  return out;
}

/** Links past the mouth (muzzle, beak), low on the head and ahead of it. */
function renderBiotaSpine_snout(v: Record<string, number>, head: RenderBiotaSpineLink): RenderBiotaSpineLink[] {
  const count = v['head.links'];
  const out: RenderBiotaSpineLink[] = [];
  const headLength = head.a.distanceTo(head.b);
  let cursor = head.a.clone().addScaledVector(head.f, -headLength * 0.3).addScaledVector(head.u, -head.ra * 0.22 * (v['spine.tall'] / 100));
  const base = (head.ra * v['head.snoutGirth']) / 100;
  for (let k = 0; k < count; k++) {
    const link: RenderBiotaSpineLink = { ...head, kind: 'snout', a: new THREE.Vector3(), b: new THREE.Vector3(), form: v['head.snoutForm'], color: v['head.snoutColor'] };
    const taper = v['head.taper'] / 100;
    link.rb = base * (1 + ((taper - 1) * k) / count);
    link.ra = base * (1 + ((taper - 1) * (k + 1)) / count);
    renderBiotaSpine_put(link, cursor, (headLength * (0.3 / count + v['head.snout'] / 100)), 1);
    cursor = link.a.clone();
    out.push(link);
  }
  return out;
}
