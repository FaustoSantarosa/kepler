// @file Names of the history: ships of human missions, and invented words of alien peoples (placeholder syllables until the alien languages exist, LIFE.md §16). The same thing always has the same name.
import { random_below } from '../../shared/random';

/** Random purpose of names (gameRandom_PURPOSE.chronicleNames). */
const PURPOSE = 49;
const SYLLABLES = ['ka', 'ri', 'to', 'ne', 'lu', 'ma', 'zo', 'xi', 've', 'ra', 'nu', 'ul', 'te', 'os', 'mi', 'dar', 'kep', 'sa', 'go', 'bei', 'ith', 'oru'];
const SHIPS = ['Halley', 'Magellan', 'Tereshkova', 'Beagle', 'Kon-Tiki', 'Laika', 'Hypatia', 'Santa Rosa', 'Meridian', 'Ulysses', 'Aurora', 'Pilar', 'Amundsen', 'Galatea', 'Rocinante', 'Nautilus'];

type Roll = (min: number, max: number) => number;

function chronicleNames_word(roll: Roll, least: number, most: number): string {
  let text = '';
  for (let i = roll(least, most); i > 0; i--) text += SYLLABLES[roll(0, SYLLABLES.length - 1)];
  return text[0].toUpperCase() + text.slice(1);
}

export function chronicleNames_people(roll: Roll): string {
  return chronicleNames_word(roll, 2, 3);
}

/** Missions made one after another never share a name. */
export function chronicleNames_ship(seed: number, mission: number): string {
  return SHIPS[(random_below(SHIPS.length, seed, 0, 0, PURPOSE) + mission * 5) % SHIPS.length];
}

/** What an alien people calls something (a CB, one of them): `owner` is the people's name, so all of them use the same word. */
export function chronicleNames_alien(seed: number, owner: string, thing: number): string {
  let calls = 0;
  let mark = 0;
  for (const c of owner) mark = (mark * 31 + c.charCodeAt(0)) & 0xffffff;
  return chronicleNames_word((min, max) => min + random_below(max - min + 1, seed, mark, thing * 64 + ++calls, PURPOSE), 2, 2);
}
