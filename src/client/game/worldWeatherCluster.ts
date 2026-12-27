// @file Cloud clusters: clouds that touch (their drawn sizes overlap, × `clusterLink` %) form one cluster each weather
// step. A cluster rains as a whole once any member reaches the rain density (or already rains), and is a storm as a
// whole once any member reaches the storm density; each member's rain then runs out faster the bigger its cluster
// (`clusterRainDrain`), to keep storms from growing for ever. Integers only, part of worldWeatherClouds' step.
import type { WorldWeatherParams } from './worldWeather';

/** What the cluster step reads and writes on a cloud (worldWeatherClouds' cloud). */
export interface WorldWeatherClusterCloud {
  id: number;
  at: number[];
  size: number;
  grow: number;
  phase: number;
  density: number;
  /** The cluster: its lowest member id. */
  cluster: number;
  /** How many clouds the cluster has. */
  members: number;
  /** 1 = its cluster is a storm (or blizzard). */
  storm: number;
  /** 1 = its cluster rains (or snows). */
  wet: number;
}

/** Links touching clouds into clusters and sets each one's cluster, member count, wet and storm flags. */
export function worldWeatherCluster_link(p: WorldWeatherParams, clouds: WorldWeatherClusterCloud[], scale: number, raining: number, fading: number): void {
  const s = p.settings;
  const n = clouds.length;
  const parent = clouds.map((_, k) => k);
  const worldWeatherCluster_root = (k: number): number => {
    while (parent[k] !== k) k = parent[k] = parent[parent[k]];
    return k;
  };
  // Drawn radius ≈ size × grow (world units × 100); fading clouds are drifting apart: never linked.
  const reach = clouds.map((c) => (c.phase === fading ? -1 : Math.floor((c.size * c.grow) / 1000)));
  for (let a = 0; a < n; a++) {
    if (reach[a] < 0) continue;
    for (let b = a + 1; b < n; b++) {
      if (reach[b] < 0) continue;
      const d = [0, 1, 2].map((k) => clouds[a].at[k] - clouds[b].at[k]);
      const distance = Math.floor((Math.floor(Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])) * p.radius) / scale);
      if (distance * 100 < (reach[a] + reach[b]) * s.clusterLink) parent[worldWeatherCluster_root(a)] = worldWeatherCluster_root(b);
    }
  }
  const groups = new Map<number, { id: number; members: number; wet: boolean; storm: boolean }>();
  for (let k = 0; k < n; k++) {
    const c = clouds[k];
    const root = worldWeatherCluster_root(k);
    const g = groups.get(root) ?? { id: c.id, members: 0, wet: false, storm: false };
    g.id = Math.min(g.id, c.id);
    if (c.phase !== fading) g.members++;
    g.wet ||= c.phase === raining || (c.phase !== fading && c.density >= s.rainDensity);
    g.storm ||= c.phase !== fading && c.density >= s.stormDensity;
    groups.set(root, g);
  }
  for (let k = 0; k < n; k++) {
    const g = groups.get(worldWeatherCluster_root(k))!;
    Object.assign(clouds[k], { cluster: g.id, members: Math.max(1, g.members), wet: g.wet ? 1 : 0, storm: g.wet && g.storm ? 1 : 0 });
  }
}

/** A raining cloud's rain timer drop this step (hundredths of a step): bigger clusters dry up faster (or slower with a negative drain). */
export function worldWeatherCluster_drain(p: WorldWeatherParams, members: number): number {
  return Math.max(p.settings.rainDrainMin, 100 + (members - 1) * p.settings.clusterRainDrain);
}
