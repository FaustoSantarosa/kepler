// @file The notes of one step: the melody (made up or remembered), the bar's chord, the bass line, the ostinato and the drums, each on the instruments its timbre mixes.
import type { MusicState, MusicStateNote, MusicStateParams } from './musicState';
import { musicState_BAR, musicState_DICE, musicState_INSTRUMENTS, musicState_REST, musicState_RULES, musicState_chance, musicState_dice, musicState_mode, musicState_rules, musicState_span, musicState_weighted } from './musicState';

/** `late`: half a step after the step (a sixteenth). */
type MusicNotesPlain = Omit<MusicStateNote, 'at'> & { late?: boolean };

/** The highest note the instruments have (MIDI): anything above comes octaves lower. */
const HIGHEST = 83;

/** Plays the step `state.at` of the phrase and writes the melody down in it. */
export function musicNotes_step(state: MusicState, params: MusicStateParams): MusicNotesPlain[] {
  const notes: MusicNotesPlain[] = [];
  musicNotes_drums(state, notes);
  const chordBar = musicNotes_chordBar(state, params);
  if (chordBar >= 0) musicNotes_chord(state, params, chordBar, notes);
  else musicNotes_bassLine(state, params, notes);
  const { phrase } = state;
  const written = phrase.tune[state.at] ?? musicState_REST;
  const note = phrase.tune ? (written === musicState_REST ? -1 : parseInt(written, 36)) : musicNotes_improvise(state, params);
  phrase.played += note < 0 ? musicState_REST : note.toString(36);
  if (note >= 0) musicNotes_melody(state, note, notes);
  musicNotes_ostinato(state, params, notes);
  return notes;
}

/** The next melody note, or -1 for silence. A run up or down tends to go on, the same way. */
function musicNotes_improvise(state: MusicState, params: MusicStateParams): number {
  const rules = musicState_rules(state, 'melody');
  if (params.density === 0) return -1;
  // Below a density of 30 runs fade too, so a sparse score is really sparse.
  const running = state.run === 0 ? 0 : Math.floor((rules.runChance * Math.min(30, params.density)) / 30);
  const push = Math.floor(((params.syncopation - 50) * rules.offbeatPush) / 50) * (state.at % 2 === 1 ? 1 : -1);
  const chance = Math.floor(((Math.floor(params.density / 2) + running + push) * rules.steps[state.at % musicState_BAR]) / 100);
  if (!musicState_chance(state, chance, musicState_DICE.note)) return -1;
  const span = musicState_span(state);
  if (musicState_chance(state, params.smoothness, musicState_DICE.smooth)) {
    const up = musicState_chance(state, rules.up + state.run * (rules.sameWay - 50), musicState_DICE.way);
    const to = state.last + (up ? 1 : -1);
    return to < 0 ? 1 : to >= span ? span - 2 : to;
  }
  const all = Array.from({ length: span }, (_, i) => i).filter((i) => i !== state.last);
  const fits = musicState_chance(state, rules.chordPull, musicState_DICE.pull) ? all.filter((i) => musicNotes_inChord(state, i)) : [];
  const from = fits.length ? fits : all;
  return from[musicState_dice(state, from.length, musicState_DICE.leap)];
}

function musicNotes_inChord(state: MusicState, note: number): boolean {
  const { scale, tune } = musicState_mode(state);
  const root = Number(state.phrase.chords[Math.floor(state.at / musicState_BAR)] ?? 0);
  return [0, 2, 4].some((third) => scale[(root + third) % 7] === tune[note % tune.length]);
}

function musicNotes_melody(state: MusicState, note: number, notes: MusicNotesPlain[]): void {
  const { tune } = musicState_mode(state);
  const step = note - state.last;
  state.run = step === 1 || step === -1 ? step : 0;
  state.last = note;
  const pitch = 12 * (musicState_rules(state, 'melody').octave + Math.floor(note / tune.length)) + state.key + tune[note % tune.length];
  const loud = 60 + 10 * musicState_dice(state, 5, musicState_DICE.loud);
  for (const [sound, share] of musicNotes_mix(state.now.melodyTimbre)) {
    const own = musicState_RULES.instruments[sound];
    musicNotes_add(state, notes, { voice: 'melody', sound, pitch: pitch + 12 * own.melodyOctave, volume: Math.floor((loud * share * own.melodyVolume) / 10000), cuts: !own.rings });
  }
}

/** The bar whose chord starts on this step: on its first step, or one step early (syncopation above 50). -1 = none. */
function musicNotes_chordBar(state: MusicState, params: MusicStateParams): number {
  const inBar = state.at % musicState_BAR;
  if (inBar !== 0 && inBar !== musicState_BAR - 1) return -1;
  const bar = Math.floor(state.at / musicState_BAR) + (inBar === 0 ? 0 : 1);
  // Both the early step and the bar's first one throw the die of the bar's number: they agree on who plays.
  const early = bar > 0 && bar < state.phrase.bars && musicNotes_early(state, params, inBar === 0 ? state.step : state.step + 1);
  return early === (inBar === 0) || bar >= state.phrase.bars || bar % Math.max(1, musicState_rules(state, 'chords').every) !== 0 ? -1 : bar;
}

function musicNotes_chord(state: MusicState, params: MusicStateParams, bar: number, notes: MusicNotesPlain[]): void {
  const rules = musicState_rules(state, 'chords');
  const root = Number(state.phrase.chords[bar] ?? 0);
  // With a bass, the low root is the bass's and the chord takes its root an octave up: only one voice down there.
  const bass = params.bass > 0;
  if (bass) musicNotes_bass(state, root, musicState_rules(state, 'bass').rootVolume, notes);
  const degrees = [0];
  if (musicState_chance(state, rules.third, musicState_DICE.third)) degrees.push(2);
  if (musicState_chance(state, rules.fifth, musicState_DICE.fifth)) degrees.push(4);
  // A seventh, ninth or eleventh: the tenser, the likelier.
  if (musicState_chance(state, params.tension, musicState_DICE.extra)) degrees.push(6 + 2 * musicState_dice(state, 3, musicState_DICE.extraWhich));
  const { scale } = musicState_mode(state);
  for (const [sound, share] of musicNotes_mix(state.now.chordTimbre)) {
    const own = musicState_RULES.instruments[sound];
    for (const degree of degrees.slice(0, own.chordNotes)) {
      const octave = rules.octave + own.chordOctave + Math.floor((root + degree) / 7) + (degree > 0 || bass ? rules.upperOctave : 0);
      const loud = degree === 0 && !bass ? 90 : 70;
      musicNotes_add(state, notes, { voice: 'chord', sound, pitch: 12 * octave + state.key + scale[(root + degree) % 7], volume: Math.floor((loud * share * own.chordVolume) / 10000), cuts: true });
    }
  }
}

/**
 * The bass between chords: a figure rolled once per tune (its groove), the same in every bar but the last and moved
 * with the chord's root; the bar's last step leads to the next root from beside it.
 */
function musicNotes_bassLine(state: MusicState, params: MusicStateParams, notes: MusicNotesPlain[]): void {
  const rules = musicState_rules(state, 'bass');
  const { phrase } = state;
  const inBar = state.at % musicState_BAR;
  if (params.bass === 0 || inBar === 0) return;
  const bar = Math.floor(state.at / musicState_BAR);
  const own = inBar + (phrase.bars > 2 && bar === phrase.bars - 1 ? musicState_BAR : 0);
  const figure = { ...state, step: phrase.groove };
  if (!musicState_chance(figure, Math.floor((rules.steps[inBar] * params.bass) / 50), musicState_DICE.bassStep + own)) return;
  const root = Number(phrase.chords[bar] ?? 0);
  if (inBar === musicState_BAR - 1) {
    // The next phrase starts at home.
    const next = Number(phrase.chords[bar + 1] ?? 0);
    const below = next > 0 && musicState_chance(figure, 50, musicState_DICE.bassWay);
    musicNotes_bass(state, next + (below ? -1 : 1), rules.lineVolume, notes);
    return;
  }
  // High roots take their fifth below and no octave, so the line stays low.
  const high = root >= 4;
  const degrees = [root, root + 2, high ? root - 3 : root + 4, high ? root : root + 7];
  musicNotes_bass(state, degrees[musicState_weighted(figure, [rules.root, rules.third, rules.fifth, rules.eighth], musicState_DICE.bassDegree + own)], rules.lineVolume, notes);
}

function musicNotes_bass(state: MusicState, degree: number, loud: number, notes: MusicNotesPlain[]): void {
  const { scale } = musicState_mode(state);
  const pitch = 12 * (musicState_rules(state, 'bass').octave + Math.floor(degree / 7)) + state.key + scale[degree % 7];
  for (const [sound, share] of musicNotes_mix(state.now.bassTimbre)) {
    musicNotes_add(state, notes, { voice: 'bass', sound, pitch, volume: Math.floor((loud * share * musicState_RULES.instruments[sound].bassVolume) / 10000), cuts: true });
  }
}

/**
 * The ostinato: a cell of one beat, four sixteenths or two eighths, again and again on the bar's chord. The cell, and for how many
 * beats of the bar it goes on, are the tune's own (its groove); the parameter is the chance that a bar has it, and its loudness.
 * Its instrument is never the chords': synth over piano or strings, piano over synth; it changes with theirs, in the same fade.
 */
function musicNotes_ostinato(state: MusicState, params: MusicStateParams, notes: MusicNotesPlain[]): void {
  const rules = musicState_rules(state, 'ostinato');
  const inBar = state.at % musicState_BAR;
  if (params.ostinato === 0 || !musicState_chance({ ...state, step: state.step - inBar }, params.ostinato, musicState_DICE.ostinatoPlays)) return;
  const figure = { ...state, step: state.phrase.groove };
  const [least, most] = rules.beats;
  if (inBar >= 2 * (least + musicState_dice(figure, Math.max(1, most - least + 1), musicState_DICE.ostinatoBeats))) return;
  const root = Number(state.phrase.chords[Math.floor(state.at / musicState_BAR)] ?? 0);
  const fast = musicState_chance(figure, rules.sixteenths, musicState_DICE.ostinatoKind);
  const { scale } = musicState_mode(state);
  const sound = state.now.chordTimbre < 75 ? 'synth' : 'piano'; // 75: the chords are half piano, half synth
  const own = musicState_RULES.instruments[sound];
  for (const i of fast ? [2 * (inBar % 2), 2 * (inBar % 2) + 1] : [inBar % 2]) {
    // The root first, then notes of the chord; the second is never the root again, so there is always a figure.
    const weights = [i === 1 ? 0 : rules.root, rules.third, rules.fifth, rules.eighth];
    const degree = root + (i === 0 ? 0 : [0, 2, 4, 7][musicState_weighted(figure, weights, musicState_DICE.ostinatoNote + i)]);
    const loud = Math.floor((rules.volume * (i === 0 ? 100 : 80) * (50 + Math.floor(params.ostinato / 2))) / 10000);
    const pitch = 12 * (rules.octave + own.melodyOctave + Math.floor(degree / 7)) + state.key + scale[degree % 7];
    musicNotes_add(state, notes, { voice: 'ostinato', sound, pitch, volume: Math.floor((loud * own.melodyVolume) / 100), cuts: true, lengthMs: rules.lengthMs, late: fast && i % 2 === 1 });
  }
}

/** Whether the chord of the bar starting at step `start` comes early. */
function musicNotes_early(state: MusicState, params: MusicStateParams, start: number): boolean {
  const percent = Math.floor((Math.max(0, params.syncopation - 50) * musicState_rules(state, 'chords').early) / 50);
  return musicState_chance({ ...state, step: start }, percent, musicState_DICE.early);
}

/** Layers that come in one by one: hat, kick, rim, crash. */
function musicNotes_drums(state: MusicState, notes: MusicNotesPlain[]): void {
  const rules = musicState_rules(state, 'drums');
  const amount = state.now.drums;
  const inBar = state.at % musicState_BAR;
  const backbeat = inBar === 2 || inBar === 6;
  const musicNotes_hit = (sound: 'hat' | 'kick' | 'rim' | 'crash', volume: number) =>
    musicNotes_add(state, notes, { voice: 'drum', sound, pitch: 0, volume: Math.floor((volume * (50 + Math.floor(amount / 2))) / 100), cuts: sound !== 'crash' });
  if (amount === 0) return;
  if (rules.beat.length > 0) {
    // A scene's own: the kick alone, on the steps it says.
    if (musicState_chance(state, rules.beat[inBar] ?? 0, musicState_DICE.kick)) musicNotes_hit('kick', rules.kickVolume);
    return;
  }
  if (amount >= rules.hatFrom) musicNotes_hit('hat', inBar === 0 ? rules.hatVolume[1] : backbeat ? Math.floor((rules.hatVolume[0] * 3) / 2) : rules.hatVolume[0]);
  if (amount >= rules.kickFrom && (inBar === 0 || (!backbeat && musicState_chance(state, Math.floor((rules.extraKick * amount) / 100), musicState_DICE.kick)))) musicNotes_hit('kick', rules.kickVolume);
  if (amount >= rules.rimFrom && backbeat) musicNotes_hit('rim', rules.rimVolume);
  if (amount >= rules.crashFrom && state.at === 0 && musicState_chance(state, rules.crashChance, musicState_DICE.crash)) musicNotes_hit('crash', rules.crashVolume);
}

/** Which instruments play and how much (%): 0 = strings, 50 = piano, 100 = synth, the two neighbors in between. */
function musicNotes_mix(timbre: number): [(typeof musicState_INSTRUMENTS)[number], number][] {
  return musicState_INSTRUMENTS.map((name, i): [(typeof musicState_INSTRUMENTS)[number], number] => [name, Math.max(0, 100 - Math.abs(2 * timbre - 100 * i))]).filter(([, share]) => share > 0);
}

function musicNotes_add(state: MusicState, notes: MusicNotesPlain[], note: MusicNotesPlain): void {
  const voice = note.voice === 'ostinato' ? 'chord' : note.voice; // its instrument follows the chords', so it fades with theirs
  const level = voice === 'melody' || voice === 'chord' || voice === 'bass' ? state.levels[voice] : 100;
  const volume = Math.min(100, Math.floor((note.volume * state.now.volume * level) / 10000));
  const pitch = note.pitch > HIGHEST ? note.pitch - 12 * Math.ceil((note.pitch - HIGHEST) / 12) : note.pitch;
  if (volume > 0) notes.push({ ...note, pitch, volume });
}
