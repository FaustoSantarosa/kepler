// @file Which maneuvering devices puff for a pitch or yaw turn, which way and how hard: rules only, no 3D (renderThingsManeuver draws them).
//
// Ship model frame: +y the nose; the turn wanted is an angular velocity `spin` perpendicular to +y. The pivot is the
// middle of the maneuvering rings (the mean height of all devices), so front and back rings fire mirrored.
// - Two rings or more: puffs blow straight out from the axis (along a device's own way out r̂), so each ring pushes
//   sideways and the rings above and below the pivot push opposite ways. A ring at height dy must blow along
//   g = sign(dy) · (ŷ × spin). That g is split exactly between at most two devices of the ring that bracket it
//   (g = a·r̂ᵢ + b·r̂ⱼ, a, b ≥ 0): one device when it lies along g, two otherwise, each by its share. Rings at the pivot
//   (a middle ring) cannot turn the ship and stay quiet. A ring of two opposite devices that cannot bracket g fires the
//   one facing it, by how much it does; when none really faces it (devices across the push), those devices puff
//   sideways (tangent), which turns the ship about their own line.
// - One ring: every device blows out, tilted along the nose by `tilt` toward the front on one half of the ship and
//   toward the back on the other (the half that must move forward blows back), by how much its side turns the ship.
// Strengths: the strongest puff of the turn is 1.

/** One device's puff for a turn. */
export interface RenderShipManeuverTurnPuff {
  /** Index into the vectors given. */
  index: number;
  /** Unit, ship model frame. */
  direction: [number, number, number];
  /** 0..1, the strongest = 1. */
  strength: number;
}

type Vec = [number, number, number];

/** Weakest share still drawn. */
const MIN_SHARE = 0.03;
const EPS = 1e-6;
/** A device of a ring that cannot bracket the push fires only facing it at least this much (cosine). */
const FACING = 0.3;

/** The puffs for the turn `spin` (unit or not, perpendicular to +y) of devices at `positions` with their ways out `outs`. */
export function renderShipManeuverTurn_puffs(positions: readonly Vec[], outs: readonly Vec[], spin: Vec, tilt: number): RenderShipManeuverTurnPuff[] {
  const w = renderShipManeuverTurn_unit([spin[0], 0, spin[2]]);
  if (!w || !positions.length) return [];
  const pivot = positions.reduce((sum, p) => sum + p[1], 0) / positions.length;
  const heights = [...new Set(positions.map((p) => Math.round((p[1] - pivot) * 1e4) / 1e4))];
  const raw = heights.length > 1 ? renderShipManeuverTurn_rings(positions, outs, w, pivot) : renderShipManeuverTurn_single(outs, w, tilt);
  const most = Math.max(0, ...raw.map((p) => p.strength));
  return most > 0 ? raw.map((p) => ({ ...p, strength: p.strength / most })).filter((p) => p.strength >= MIN_SHARE) : [];
}

function renderShipManeuverTurn_rings(positions: readonly Vec[], outs: readonly Vec[], w: Vec, pivot: number): RenderShipManeuverTurnPuff[] {
  const along = renderShipManeuverTurn_cross([0, 1, 0], w); // ŷ × spin
  const rings = new Map<number, number[]>();
  positions.forEach((p, i) => {
    const key = Math.round((p[1] - pivot) * 1e4);
    rings.set(key, [...(rings.get(key) ?? []), i]);
  });
  const span = Math.max(...positions.map((p) => Math.abs(p[1] - pivot)));
  const out: RenderShipManeuverTurnPuff[] = [];
  for (const [key, members] of rings) {
    const dy = key / 1e4;
    if (Math.abs(dy) < span * 0.05) continue; // at the pivot: no lever
    const g: Vec = [along[0] * Math.sign(dy), 0, along[2] * Math.sign(dy)];
    const split = renderShipManeuverTurn_split(members, outs, g);
    if (!split.length) {
      // No device faces the push (two devices across it): they puff sideways (σ·(ŷ × r̂)), which turns the ship along
      // σ·dy·r̂, so a device lying along the turn's axis does it.
      for (const i of members) {
        const r = renderShipManeuverTurn_flat(outs[i]);
        const share = renderShipManeuverTurn_dot(r, w) * Math.sign(dy);
        if (Math.abs(share) < FACING) continue;
        const t = renderShipManeuverTurn_cross([0, 1, 0], r);
        const sign = Math.sign(share);
        out.push({ index: i, direction: [t[0] * sign, 0, t[2] * sign], strength: Math.abs(share) * (Math.abs(dy) / span) });
      }
      continue;
    }
    for (const [index, share] of split) out.push({ index, direction: renderShipManeuverTurn_flat(outs[index]), strength: share * (Math.abs(dy) / span) });
  }
  return out;
}

/** g as the cheapest mix of at most two of the ring's ways out with no negative share. */
function renderShipManeuverTurn_split(members: readonly number[], outs: readonly Vec[], g: Vec): [number, number][] {
  const flat = members.map((i) => renderShipManeuverTurn_flat(outs[i]));
  let best: [number, number][] | null = null;
  let cost = Infinity;
  flat.forEach((u, a) => {
    if (renderShipManeuverTurn_dot(u, g) > 1 - 1e-4 && 1 < cost) [best, cost] = [[[members[a], 1]], 1];
    for (let b = a + 1; b < flat.length; b++) {
      const v = flat[b];
      const det = u[0] * v[2] - u[2] * v[0];
      if (Math.abs(det) < 1e-3) continue;
      const sa = (g[0] * v[2] - g[2] * v[0]) / det;
      const sb = (u[0] * g[2] - u[2] * g[0]) / det;
      if (sa < -EPS || sb < -EPS || sa + sb >= cost) continue;
      best = [[members[a], Math.max(0, sa)], [members[b], Math.max(0, sb)]];
      cost = sa + sb;
    }
  });
  if (best) return best;
  // Cannot bracket g (two opposite devices, or one): the ones really facing it, by how much (none: the caller puffs sideways).
  return flat.map((u, k): [number, number] => [members[k], renderShipManeuverTurn_dot(u, g)]).filter(([, s]) => s > FACING);
}

function renderShipManeuverTurn_single(outs: readonly Vec[], w: Vec, tilt: number): RenderShipManeuverTurnPuff[] {
  // Blowing along σ·ŷ at r̂ pushes that side by −σ·ŷ, turning the ship along σ·(ŷ × r̂): σ follows (ŷ × r̂)·spin.
  return outs.map((o, index) => {
    const r = renderShipManeuverTurn_flat(o);
    const side = renderShipManeuverTurn_dot(renderShipManeuverTurn_cross([0, 1, 0], r), w);
    const sign = side > 0 ? 1 : -1;
    const direction: Vec = [r[0] * Math.cos(tilt), sign * Math.sin(tilt), r[2] * Math.cos(tilt)];
    return { index, direction, strength: Math.abs(side) };
  }).filter((p) => p.strength >= FACING / 3); // a device lying along the turn's axis cannot help
}

/** A way out laid flat (perpendicular to +y) and made unit. */
function renderShipManeuverTurn_flat(v: Vec): Vec {
  return renderShipManeuverTurn_unit([v[0], 0, v[2]]) ?? [1, 0, 0];
}

function renderShipManeuverTurn_unit(v: Vec): Vec | null {
  const length = Math.hypot(v[0], v[1], v[2]);
  return length < EPS ? null : [v[0] / length, v[1] / length, v[2] / length];
}

function renderShipManeuverTurn_cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function renderShipManeuverTurn_dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
