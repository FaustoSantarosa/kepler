// @file What the score plays next, decided at the end of each phrase: something new, the same again or a remembered tune (maybe varied); its key, mode, length and chords.
import type { MusicState, MusicStateMemory, MusicStateParams, MusicStatePhrase, MusicStateScene, MusicStateVariation } from './musicState';
import { musicState_BAR, musicState_DICE, musicState_RULES, musicState_chance, musicState_dice, musicState_modeNames, musicState_rules, musicState_steer, musicState_weighted } from './musicState';
import { musicMemory_bars, musicMemory_find, musicMemory_pick, musicMemory_pickVariation, musicMemory_store, musicMemory_vary } from './musicMemory';

/** Ends the phrase and starts the next one. */
export function musicPhrase_next(state: MusicState, wanted: MusicStateParams): void {
  musicMemory_store(state);
  musicPhrase_start(state, musicState_steer(state, wanted));
}

/** Another scene, at the start of a bar: the phrase ends there, finished or not, and the new composition begins at once, nothing sliding. */
export function musicPhrase_scene(state: MusicState, wanted: MusicStateParams, scene: MusicStateScene): void {
  state.phrase.chords = state.phrase.chords.slice(0, Math.max(1, state.at / musicState_BAR)); // what was played of it may be remembered
  musicMemory_store(state);
  if (!state.scene) state.home = state.key;
  state.scene = scene;
  state.key = (state.home + (scene ? musicState_RULES.scenes[scene].keyShift : 0) + 12) % 12;
  const params = musicState_steer(state, wanted);
  Object.assign(state.now, { tempo: params.tempo, volume: params.volume, drums: params.drums });
  musicPhrase_start(state, params);
}

function musicPhrase_start(state: MusicState, params: MusicStateParams): void {
  state.phrases++;
  const modes = musicState_modeNames().length;
  state.mode = Math.min(modes - 1, Math.floor((params.brightness * modes) / 100));
  const { tune, why } = musicPhrase_choose(state, params);
  const asked = why === 'asked';
  if (tune?.moment && (asked || musicState_chance(state, musicState_RULES.memory.homeKey, musicState_DICE.home))) state.key = tune.key;
  else if (musicState_chance(state, params.modulation, musicState_DICE.modulate)) {
    const steps = musicState_rules(state, 'phrase').keySteps;
    state.key = (state.key + steps[musicState_dice(state, steps.length, musicState_DICE.keyStep)]) % 12;
  }
  // A tune the game asks for comes back as it was, so it is recognized at once.
  const vary = tune && !asked && musicState_chance(state, params.variation, musicState_DICE.vary);
  state.phrase = musicPhrase_make(state, params, tune, why, vary ? musicMemory_pickVariation(state) : '');
  state.at = 0;
}

/** Weights: novelty, repetition (less each time in a row) and recall. */
function musicPhrase_choose(state: MusicState, params: MusicStateParams): { tune?: MusicStateMemory; why: MusicStatePhrase['why'] } {
  const asked = musicMemory_find(state, state.asked);
  state.asked = 0;
  if (asked) return { tune: asked, why: 'asked' };
  const same = musicMemory_find(state, state.phrase.memory);
  const other = musicMemory_pick(state);
  let again = same ? params.repetition * 100 : 0;
  for (let i = 0; i < state.phrase.again; i++) again = Math.floor((again * musicState_rules(state, 'phrase').tiredPercent) / 100);
  const pick = musicState_weighted(state, [params.novelty * 100, again, other ? params.recall * 100 : 0], musicState_DICE.choice);
  if (pick === 1) return { tune: same, why: 'repeat' };
  return pick === 2 ? { tune: other, why: 'recall' } : { why: 'improvise' };
}

export function musicPhrase_make(state: MusicState, params: MusicStateParams, tune: MusicStateMemory | undefined, why: MusicStatePhrase['why'], variation: MusicStateVariation | ''): MusicStatePhrase {
  if (!tune) {
    const lengths = musicState_rules(state, 'phrase').bars;
    const bars = Math.max(1, lengths[musicState_dice(state, lengths.length, musicState_DICE.bars)]);
    return { bars, chords: musicPhrase_chords(state, params, bars), tune: '', played: '', memory: 0, groove: state.step, variation: '', again: 0, why };
  }
  tune.plays++;
  const { notes, chords } = musicMemory_vary(state, tune, variation);
  const bars = musicMemory_bars(notes);
  const again = why === 'repeat' ? state.phrase.again + 1 : 0;
  return { bars, chords: variation === 'reharmonize' ? musicPhrase_chords(state, params, bars) : chords, tune: notes, played: '', memory: tune.id, groove: tune.groove, variation, again, why };
}

/** One root per bar: home first, then by weights that go from calm to tense. */
function musicPhrase_chords(state: MusicState, params: MusicStateParams, bars: number): string {
  const { calmRoots, tenseRoots } = musicState_rules(state, 'chords');
  const weights = calmRoots.map((calm, i) => calm * (100 - params.tension) + tenseRoots[i] * params.tension);
  let chords = '0';
  for (let bar = 1; bar < bars; bar++) chords += musicState_weighted(state, weights, musicState_DICE.root + bar);
  return chords;
}
