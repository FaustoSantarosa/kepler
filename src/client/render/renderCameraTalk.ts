// @file The camera in a conversation: it swings round the player until it stands 60° off the line from behind the player to the speaker, closer than when walking, looking between the two; afterwards it goes back the same way.
//
// On the straight line both make, 0° is right behind the player and 180° behind the speaker (config_CAMERA_TALK.degrees).
// The side is chosen once per conversation: the one with more room (cliffs, cave rock), else the nearer.
// Who hovers over the player, is tall or stands lower (config_CAMERA_TALK.apart) makes it look up or down and step back.
// Then it fits what is said (renderCameraTalk_fit): it turns, and steps back when that is not enough, until the whole text and the player are in the picture.
// renderCamera asks for the heading and mixes the pose and look point in by the share; its own springs do the moving.
import * as THREE from 'three';
import { config_CAMERA_TALK } from '../../shared/config';
import type { RenderBubblesSpeech } from './renderBubbles';
import { renderCameraGround_free } from './renderCameraGround';
import { renderCameraSpring_create, renderCameraSpring_createVector, renderCameraSpring_reset, renderCameraSpring_resetVector, renderCameraSpring_to, renderCameraSpring_toVector } from './renderCameraSpring';
import { renderCaveRoom_free } from './renderCaveRoom';
import { renderCells_inCaveLayer } from './renderCells';

/** 0 walking … 1 in a conversation. */
const share = renderCameraSpring_create();
/** From the player to the speaker, along the ground (kept while the camera goes back). */
const between = renderCameraSpring_createVector();
/** How much higher than usual the speaker's top is over the player's feet (world units; negative: lower). */
const apart = renderCameraSpring_create();
/** To fit what is said: how far back it steps (world units), and how much it turns up and to the left (radians). */
const fit = { back: renderCameraSpring_create(), up: renderCameraSpring_create(), left: renderCameraSpring_create() };
/** 1 or -1 once chosen; 0 = no conversation. */
let side = 0;
/** One side has more room than the other from this much on (share of the way out to the camera). */
const ROOMIER = 0.15;

export const renderCameraTalk_share = (): number => share.value;

/** One value of the pose, for how high the speaker is. */
export function renderCameraTalk_pose(key: keyof typeof config_CAMERA_TALK.pose): number {
  const { pose, apart: by } = config_CAMERA_TALK;
  if (key === 'lookUp') return pose.lookUp + by.lookUp * apart.value;
  if (key === 'back') return pose.back + by.back * Math.abs(apart.value) + fit.back.value;
  if (key === 'height') return pose.height + by.height * Math.max(0, apart.value);
  return pose[key];
}

/** Whoever is talked with: where it is, and how high over that its body goes. */
export interface RenderCameraTalkSpeaker {
  at: THREE.Vector3;
  top: number;
  /** What it says now; null: nothing. */
  speech?: RenderBubblesSpeech | null;
}

/** Half way to the speaker, as far as the camera has gone over to it. */
export const renderCameraTalk_middle = (): THREE.Vector3 => between.value.clone().multiplyScalar(0.5);

/**
 * Each frame: where the camera should head (along the ground, unit), or null when not in a conversation. `heading`: where the camera heads now; `head`: how high over `position` the line of sight starts.
 */
export function renderCameraTalk_heading(speaker: RenderCameraTalkSpeaker | null, position: THREE.Vector3, up: THREE.Vector3, heading: THREE.Vector3, head: number, frame: THREE.Object3D, dt: number): THREE.Vector3 | null {
  const c = config_CAMERA_TALK;
  const toward = speaker ? speaker.at.clone().sub(position) : null;
  const over = speaker && toward ? toward.dot(up) + Math.max(speaker.top, c.apart.usual) - c.apart.usual : 0;
  toward?.addScaledVector(up, -toward.dot(up));
  if (!toward || toward.lengthSq() < 1e-4) {
    renderCameraSpring_to(share, 0, c.rate, dt);
    side = 0;
    return null;
  }
  if (share.value < 0.01) renderCameraSpring_resetVector(between, toward);
  if (share.value < 0.01) renderCameraSpring_reset(apart, 0);
  renderCameraSpring_to(apart, THREE.MathUtils.clamp(over, -c.apart.most, c.apart.most), c.rate, dt);
  renderCameraSpring_toVector(between, toward, c.rate, dt);
  renderCameraSpring_to(share, 1, c.rate, dt);
  toward.normalize();
  const [left, right] = [1, -1].map((s) => toward.clone().applyAxisAngle(up, s * THREE.MathUtils.degToRad(c.degrees)));
  if (side === 0) {
    const eye = position.clone().addScaledVector(up, head);
    const [roomLeft, roomRight] = [left, right].map((way) => {
      const spot = position.clone().addScaledVector(up, c.pose.height).addScaledVector(way, -c.pose.back);
      const free = renderCameraGround_free(eye, spot, frame);
      return renderCells_inCaveLayer() ? Math.min(free, renderCaveRoom_free(eye, spot, frame)) : free;
    });
    side = Math.abs(roomLeft - roomRight) > ROOMIER ? Math.sign(roomLeft - roomRight) : left.dot(heading) >= right.dot(heading) ? 1 : -1;
  }
  return side > 0 ? left : right;
}

/**
 * Each frame, once the camera is placed and looks at the two: turns it (and has it step back, from the next frame on) so
 * that the whole speech and the player are in the picture. `position`: the player's feet; `forward`: the camera's heading.
 */
export function renderCameraTalk_fit(camera: THREE.PerspectiveCamera, speaker: RenderCameraTalkSpeaker | null, position: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3, dt: number): void {
  const { rate, fit: c } = config_CAMERA_TALK;
  const speech = speaker?.speech;
  const wanted = { back: 0, up: 0, left: 0 };
  if (speaker && speech) {
    camera.updateMatrixWorld();
    const foot = camera.worldToLocal(speaker.at.clone().addScaledVector(up, speech.over));
    const player = camera.worldToLocal(position.clone().addScaledVector(up, c.player));
    const away = forward.clone().transformDirection(camera.matrixWorldInverse);
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = tall * camera.aspect;
    // Where each may be on the picture (-1 … 1), as angles off the line of sight.
    const highest = Math.atan(tall * (1 - 2 * speech.tall));
    const lowest = Math.atan(tall * c.lowest);
    const side = Math.atan(wide * Math.max(0, 1 - speech.wide));
    const playerSide = Math.atan(wide * c.side);
    // The turns that do, with the camera `back` farther away than now: at least `from`, at most `to`.
    const renderCameraTalk_turns = (back: number) => {
      const [f, p] = [foot, player].map((at) => {
        const q = at.clone().addScaledVector(away, back);
        const depth = Math.max(0.1, -q.z);
        return { x: Math.atan(q.x / depth), y: Math.atan(q.y / depth) };
      });
      return { up: { from: f.y - highest, to: p.y - lowest }, left: { from: Math.max(-f.x - side, -p.x - playerSide), to: Math.min(-f.x + side, -p.x + playerSide) } };
    };
    const now = fit.back.value;
    const renderCameraTalk_fits = (back: number): boolean => { const t = renderCameraTalk_turns(back - now); return t.up.from <= t.up.to && t.left.from <= t.left.to; };
    if (!renderCameraTalk_fits(0)) {
      let [near, far] = [0, c.most];
      for (let i = 0; i < 12; i++) {
        const middle = (near + far) / 2;
        if (renderCameraTalk_fits(middle)) far = middle;
        else near = middle;
      }
      wanted.back = far;
    }
    const t = renderCameraTalk_turns(0);
    // The speech goes first when both cannot be.
    wanted.up = Math.max(t.up.from, Math.min(t.up.to, 0));
    wanted.left = t.left.from <= t.left.to ? THREE.MathUtils.clamp(0, t.left.from, t.left.to) : (t.left.from + t.left.to) / 2;
  }
  renderCameraSpring_to(fit.back, wanted.back, rate, dt);
  renderCameraSpring_to(fit.up, wanted.up, rate, dt);
  renderCameraSpring_to(fit.left, wanted.left, rate, dt);
  if (Math.abs(fit.up.value) + Math.abs(fit.left.value) < 1e-5) return;
  camera.rotateOnWorldAxis(up, fit.left.value);
  camera.rotateX(fit.up.value);
}
