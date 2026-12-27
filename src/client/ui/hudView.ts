// @file What the HUD is handed to draw (hudScreen): plain numbers and colors, already decided by the app (or the
// interface lab). Nothing here reads the game.

/** The keys the HUD shows (peerProtocol key names). */
export type HudViewKey = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'leftHand' | 'rightHand' | 'jump' | 'pause';

/** A crew member in trouble: air = short of oxygen (it beats), hurt = low on health (it beats in emergency red and sends waves); '' = fine. */
export type HudViewAlarm = '' | 'air' | 'hurt';

/** What a key would do now. */
export interface HudViewLabel {
  /** An action id ('board', 'warp', 'grab'…): its words are uiText's verb_ or act_ + id. */
  id: string;
  /** The {name} in its words, when they have one ('' = a robot with no name). */
  name?: string;
  /** The label's second line: what it is done with or to ('' or missing = one line). */
  what?: string;
  /** Not in force yet (still loading). */
  dim: boolean;
  /** How much of the contour round key and label is drawn, 0..1. */
  load: number;
  /** Blinking: its dark half now. */
  off: boolean;
}

/** Which keys do something; the others are not drawn. */
export interface HudViewKeys {
  /** W A S D, and Q E. */
  walk: boolean;
  turn: boolean;
  /** `both` = J and K together: one wide label over L's. */
  labels: { leftHand?: HudViewLabel; rightHand?: HudViewLabel; jump?: HudViewLabel; both?: HudViewLabel };
}

/** A planet or moon on the system curve. */
export interface HudViewBody {
  /** The body's number in the solar system. */
  index: number;
  /** What it goes round: how far (world units) and in which direction it is now, seen from above (radians, screen-wise: x right, z down). */
  orbit: number;
  angle: number;
  /** Icosphere subdivision (its size; radius = size / 2 world units). */
  size: number;
  /** The body the player is on (filled). */
  current: boolean;
  /** Colors of the crew members on it (shown as a pie), the player's own excluded. */
  crew: string[];
}

export interface HudViewPlanet extends HudViewBody {
  moons: HudViewBody[];
}

/** Somewhere in the solar system: on a body, or in space (world units from the system's center, seen from above). */
export type HudViewSpot = { body: number } | { x: number; z: number };

export interface HudViewSystem {
  /** The current body's radius (world units): the curves' curvature. */
  radius: number;
  /** Suns' radii (world units), and where each one is. */
  suns: number[];
  sunSpots: { x: number; z: number }[];
  /** The player, and the crew's ship when it is on another body or in space without them. */
  me: HudViewSpot;
  ship: HudViewSpot | null;
  /** Where the ship the player is in points, seen from above (its length 1 along the orbits' plane, 0 square to it); null in none. */
  nose: { x: number; z: number } | null;
  planets: HudViewPlanet[];
  /** Colors of the crew members flying in space (hexagons after the last planet). */
  inSpace: string[];
}

/** A map cell: hole, sea, ground with no cloud, a cloud, a raining/snowing cloud, a storm/blizzard. */
export type HudViewCellKind = 'hole' | 'sea' | 'clear' | 'cloud' | 'rain' | 'storm';

export interface HudViewCell {
  /** The body's cell. */
  cell: number;
  /** Steps from the player (0, 0), before the map's turn; y up. No two cells are closer than 1. */
  x: number;
  y: number;
  /** Radians, counter-clockwise: the way to one of its neighbors. */
  turn: number;
  /** 6, or 5 (one of the body's 12 pentagons). */
  sides: number;
  kind: HudViewCellKind;
  /** Someone stands here (their color), or 'ship'. */
  mark: string;
  /** How they are doing (the worst of those here). */
  alarm?: HudViewAlarm;
}

export interface HudViewMap {
  /** Each cell once, the player's own first. */
  cells: HudViewCell[];
  /** Radians: turn of the map on screen (the player's facing up). */
  turn: number;
  /** Radians on screen (0 = up, clockwise) toward the north pole; null = too little gravity (the arrow spins). */
  north: number | null;
  /** Near a pole: the arrow turns wildly. */
  pole: boolean;
  /** Crew members on this body but outside the cells shown (their direction on screen, radians, 0 = up). */
  offMap: { angle: number; color: string; alarm?: HudViewAlarm }[];
  /** GPS broken or no battery: the bare grid, in red, and ERROR. */
  broken: boolean;
  /** The player's color, and how they are doing. */
  me: string;
  meAlarm?: HudViewAlarm;
}

/** One material of a robot's next build: its symbol; `have`: it lacks none. */
export interface HudViewNeed {
  text: string;
  have: boolean;
}

export interface HudViewComm {
  /** Its thing: whose bar it is while bars move and merge. */
  id: number;
  name: string;
  color: string;
  /** The player at this screen. */
  me: boolean;
  /** NPC crew mate or robot: rolling text instead of a wave. */
  npc: boolean;
  /** Voice level now 0..1 (players). */
  level: number;
  /** NPC: what it said last ('' none), and a number of its own for each thing said. */
  text: string;
  said: number;
  /** Robots: what their next build takes, always in sight at the start of their bar. */
  needs?: readonly HudViewNeed[];
  /** Its helmet's emitter / receiver work (with the helmet off nothing is broken, only silent). */
  emitter: boolean;
  receiver: boolean;
  /** Its own wavelength (players), 0..1. */
  wave: number;
  alarm?: HudViewAlarm;
}

/** A ship or dome with a player of the crew in it: whoever is inside shares one comm bar, twice as wide. */
export interface HudViewPlace {
  id: number;
  /** The label's two lines, and the second one's color. */
  title: string;
  second: string;
  secondColor: string;
  /** Who is inside (HudViewComm ids), its captain (or the first player) first. */
  members: number[];
  /** Aliens that came along: a plus each, after the members' hexagons. */
  aliens: readonly { id: number; color: string }[];
  /** The one marked as captain; a dome has none. */
  captain?: number;
}

export interface HudViewAmbient {
  /** Sensor broken or no battery: the bare circle, in red, and ERROR. */
  broken: boolean;
  /** An id of hudScreen.config.json ambient.order. */
  ambient: string;
  temperature: number;
  /** Radiation where the player stands, 0 none … 9 deadly (the outside's, whatever shelters them). */
  radiation: number;
  /** Lowest and highest habitable temperature (the game's own: worldBody.config.json `habitable.temperature`). */
  habitable: readonly [number, number];
  heights: HudViewHeights;
}

/** Distances from the CB's center (world units); null = it has none. */
export interface HudViewHeights {
  /** The farthest any atmosphere of the game reaches: the sensor's height, with a little over. */
  most: number;
  atmosphere: number | null;
  sea: number | null;
  /** The ground's mean height. */
  surface: number;
  /** The lowest floor of its caves. */
  cave: number | null;
}

/** What is costing the player health now (its own piece of the HUD flashes red). */
export interface HudViewDrains {
  food: boolean;
  sleep: boolean;
  oxygen: boolean;
  temperature: boolean;
  radiation: boolean;
}

/** The crew ship's levels (0..1), and whether its reactor works. */
export interface HudViewShip {
  fuel: number;
  /** 0 while its life support is broken. */
  oxygen: number;
  /** Over 1 when loose batteries charged it over what it holds. */
  battery: number;
  reactor: boolean;
  /** How many the ship has of each; two fuel lights per thruster. */
  lights: { thrusters: number; oxygen: number; battery: number; reactor: number };
}

export interface HudView {
  /** Dark sky: ink and paper swap (not the bottom bars' backgrounds, not "no ambient"). */
  night: boolean;
  helmetOn: boolean;
  /** The player is in a ship or in a dome ('' = outside): the maps change, and show without a helmet too. */
  inside: '' | 'ship' | 'dome';
  /** On a body (the system curve shows); false flying in space. */
  landed: boolean;
  minutes: number;
  /** 0..1 */
  health: number;
  /** Its color; hurt: the bar beats and the HUD's main color is the emergency red. */
  healthLevel: 'good' | 'warn' | 'hurt';
  /** Heartbeats since the start (hudAlarm): whole numbers are beats. */
  beats: number;
  sleep: number;
  food: number;
  drains: HudViewDrains;
  /** Keys held now. */
  pressed: ReadonlySet<HudViewKey>;
  /** Each key's first bound code (KeyboardEvent.code). */
  codes: Record<HudViewKey, string>;
  keys: HudViewKeys;
  system: HudViewSystem | null;
  /** 0..1, null = its sensor is broken. */
  battery: number | null;
  /** 0..1 (there is no oxygen sensor to break). */
  oxygen: number;
  /** The tank is nearly empty: all its dots flash red. */
  oxygenLow: boolean;
  /** Breathing from the tank (no oxygen outside). */
  oxygenBlink: boolean;
  jet: number;
  jetBlink: boolean;
  /** In the crew's ship; null anywhere else. */
  ship: HudViewShip | null;
  map: HudViewMap | null;
  comm: HudViewComm[];
  places: HudViewPlace[];
  ambient: HudViewAmbient;
}
