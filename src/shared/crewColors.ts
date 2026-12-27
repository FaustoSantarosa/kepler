// @file Crew colors by seat: the host is always the first, the second player the second… (same in every game). NPC crew
// mates and the crew robot have their own. Used by the HUD (map, comm bars, system map) and by the suits in 3D.

/** Players by seat (join order): host violet, then lime, orchid, green, periwinkle. Greens and purples in turn, one palette with the robot's; far enough apart in hue (the 3D suits take only that) and all clear on black (contrast ≥ 5.9). */
export const crewColors_PLAYERS: readonly string[] = ['#a366ff', '#c6ff3d', '#ff7af0', '#3aad2c', '#aab2ff'];
/** NPC crew mates, in the order they joined the crew: outside the players' greens and purples. */
export const crewColors_NPCS: readonly string[] = ['#3fb4ff', '#ffb02e', '#ff6f5e', '#e6cf96', '#86ecff', '#b8743f', '#8aa2b0', '#eeeeee'];
/** The crew robot. */
export const crewColors_ROBOT = '#00e0a0';
/** Other missions' and alien peoples' robots, in the comm system. */
export const crewColors_OTHERS: readonly string[] = ['#ffd86b', '#ff9fb0', '#9fe8c0', '#c9b8ff', '#f0a060', '#a8d0e8'];
/** The crew's ship: only its name tag. */
export const crewColors_SHIP = '#ffffff';

/** The color of a crew member: seat ≥ 0 a player's, npc ≥ 0 an NPC mate's (seat −1), else the robot's. */
export function crewColors_of(seat: number, npc: number): string {
  if (seat >= 0) return crewColors_PLAYERS[seat % crewColors_PLAYERS.length];
  if (npc >= 0) return crewColors_NPCS[npc % crewColors_NPCS.length];
  return crewColors_ROBOT;
}

/** The color of a robot of someone else's, by its group. */
export function crewColors_other(group: number): string {
  return crewColors_OTHERS[group % crewColors_OTHERS.length];
}

/** A '#rrggbb' color's hue, 0..1 (the 3D suit takes a hue). */
export function crewColors_hue(color: string): number {
  const n = parseInt(color.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h / 6;
}
