// @file A big sound (gameBoom) heard with no flight and no music under way, as the take-off in the waiting room: the coming flight's own sound, in the key its score will start in. Everything from the seed.
import type { GameBoomCause } from './gameBoom';
import { gameBoom_of } from './gameBoom';
import { gameMusic_new, gameMusic_params } from './gameMusic';
import { musicGrid_notes, musicGrid_of } from './musicGrid';
import type { MusicStateNote } from './musicState';

/** The notes, all at once: play them when it happens (there is no grid to wait for; their `at` means nothing). */
export function gameBoomAlone_notes(seed: number, cause: GameBoomCause): MusicStateNote[] {
  const { score, now } = gameMusic_new(seed);
  return musicGrid_notes(score, musicGrid_of(score, gameMusic_params(now), 0), gameBoom_of(seed, cause), 0, 100);
}
