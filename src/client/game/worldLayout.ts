// @file Fixed world content (landmarks on the planet), the same for every browser. Data only: how it looks is render's job.
//
// Built from a fixed seed, so it never travels in the snapshot: every browser (and a new host) gets the same list.
// If landmarks ever become changeable (cut a tree), their changes must go into the snapshot.
import type { PlanetMathVec3 } from './planetMath';

const LANDMARK_COUNT = 70;
const LANDMARK_SEED = 42;

export interface WorldLayoutLandmark {
  kind: 'tree' | 'rock';
  /** Unit vector from the planet center to where it stands. */
  position: PlanetMathVec3;
  /** Size factor, around 0.5–1.5. */
  size: number;
}

export function worldLayout_landmarks(): WorldLayoutLandmark[] {
  const random = worldLayout_seededRandom(LANDMARK_SEED);
  const landmarks: WorldLayoutLandmark[] = [];
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    // Order of random() calls matters: it fixes where everything stands.
    const z = random() * 2 - 1;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - z * z);
    const kind = random() > 0.4 ? 'tree' : 'rock';
    const size = 0.5 + random();
    landmarks.push({ kind, position: [ring * Math.cos(angle), ring * Math.sin(angle), z], size });
  }
  return landmarks;
}

/** Deterministic pseudo-random numbers in [0, 1) (mulberry32). */
function worldLayout_seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
