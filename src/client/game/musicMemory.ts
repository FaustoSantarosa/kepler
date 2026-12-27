// @file What the score remembers: keeps finished tunes (important moments longer and more often), forgets the rest, picks one to bring back and varies it without changing the memory.
import type { MusicState, MusicStateMemory, MusicStateVariation } from './musicState';
import { musicState_BAR, musicState_DICE, musicState_REST, musicState_RULES, musicState_chance, musicState_dice, musicState_rules, musicState_span, musicState_weighted } from './musicState';

/**
 * The phrase just ended: an ordinary tune is kept a short while; if an important moment fell in it, it is likely (its
 * importance in %) kept for long. A moment over a phrase with too few notes waits for the next one.
 */
export function musicMemory_store(state: MusicState): void {
  const { memory: rules } = musicState_RULES;
  const { phrase } = state;
  let tune = musicMemory_find(state, phrase.memory);
  if (!tune) {
    if (state.scene) return; // a scene's own music is not a tune of the crew's; a moment waits for the next one that is
    if ([...phrase.played].filter((c) => c !== musicState_REST).length < rules.minNotes) return;
    tune = { id: state.nextId++, notes: phrase.played, chords: phrase.chords, key: state.key, moment: '', groove: phrase.groove, importance: rules.ordinary, born: state.step, plays: 0 };
    state.memories.push(tune);
    phrase.memory = tune.id;
  }
  if (state.moment) {
    if (musicState_chance(state, state.importance, musicState_DICE.keep)) {
      // A tune that already belongs to a moment keeps its name unless the new one matters more, and grows either way.
      if (!tune.moment || state.importance > tune.importance) tune.moment = state.moment;
      tune.importance = Math.min(100, Math.max(tune.importance + rules.again, state.importance));
    }
    state.moment = '';
    state.importance = 0;
  }
  if ((state.phrases + 1) % Math.max(1, rules.fadeEvery) === 0) {
    for (const m of state.memories) m.importance = Math.max(Math.min(m.importance, m.moment ? rules.momentFloor : 1), m.importance - rules.fade);
  }
  musicMemory_forget(state, false, rules.recentMax);
  musicMemory_forget(state, true, rules.momentMax);
}

/** Drops the least important (then the oldest) of one group until `max` are left, never the tune being played. */
function musicMemory_forget(state: MusicState, moments: boolean, max: number): void {
  const group = state.memories.filter((m) => (m.moment !== '') === moments).sort((a, b) => a.importance - b.importance || a.id - b.id);
  let extra = group.length - Math.max(1, max);
  for (const m of group) {
    if (extra <= 0) return;
    if (m.id === state.phrase.memory) continue;
    state.memories = state.memories.filter((other) => other !== m);
    extra--;
  }
}

export function musicMemory_find(state: MusicState, id: number): MusicStateMemory | undefined {
  return id ? state.memories.find((m) => m.id === id) : undefined;
}

/** A tune to bring back, by importance; never the one that just played. Undefined if there is no other. */
export function musicMemory_pick(state: MusicState): MusicStateMemory | undefined {
  const others = state.memories.filter((m) => m.id !== state.phrase.memory);
  return others[musicState_weighted(state, others.map((m) => m.importance), musicState_DICE.which)];
}

export function musicMemory_pickVariation(state: MusicState): MusicStateVariation {
  const names = Object.keys(musicState_RULES.variations) as MusicStateVariation[];
  const weights = musicState_rules(state, 'variations');
  return names[musicState_weighted(state, names.map((n) => weights[n]), musicState_DICE.variation)];
}

/** The memory's notes and chords, varied. The memory itself never changes, so a tune stays recognizable for ever. */
export function musicMemory_vary(state: MusicState, memory: MusicStateMemory, variation: MusicStateVariation | ''): { notes: string; chords: string } {
  const top = musicState_span(state) - 1;
  const notes = [...memory.notes].map((c) => (c === musicState_REST ? -1 : Math.min(top, parseInt(c, 36))));
  const played = notes.filter((n) => n >= 0);
  const low = Math.min(...played);
  const high = Math.max(...played);
  const musicMemory_same = (list: number[], chords = memory.chords) => ({ notes: list.map((n) => (n < 0 ? musicState_REST : n.toString(36))).join(''), chords });
  const musicMemory_die = (i: number, percent: number) => musicState_chance(state, percent, musicState_DICE.tune + i);
  if (played.length === 0) return musicMemory_same(notes);
  switch (variation) {
    case 'shift': {
      // Anywhere the whole tune still fits, so its shape never breaks.
      const room = top - (high - low);
      const to = musicState_dice(state, room, musicState_DICE.amount);
      const by = room > 0 ? (to >= low ? to + 1 : to) - low : 0;
      return musicMemory_same(notes.map((n) => (n < 0 ? n : n + by)));
    }
    case 'ornament':
      return musicMemory_same(notes.map((n, i) => {
        const next = notes[i + 1] ?? -1;
        if (n >= 0 || next < 0 || !musicMemory_die(i, 60)) return n;
        return next > 0 ? next - 1 : next + 1;
      }));
    case 'thin':
      return musicMemory_same(notes.map((n, i) => (i % 2 === 1 && musicMemory_die(i, 70) ? -1 : n)));
    case 'invert':
      return musicMemory_same(notes.map((n) => (n < 0 ? n : low + high - n)));
    case 'backwards':
      return musicMemory_same([...notes].reverse());
    case 'slow':
      if (memory.chords.length * 2 > musicState_rules(state, 'phrase').maxBars) return musicMemory_same(notes);
      return musicMemory_same(notes.flatMap((n) => [n, -1]), [...memory.chords].map((c) => c + c).join(''));
    default:
      return musicMemory_same(notes);
  }
}

/** Bars of a tune. */
export function musicMemory_bars(notes: string): number {
  return Math.max(1, Math.ceil(notes.length / musicState_BAR));
}
