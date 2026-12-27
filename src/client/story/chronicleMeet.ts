// @file The words a conversation begins with (chronicleMeet.json, decision 0124): "who are you?", "I am…", a greeting to somebody already met; what missions call out over the comms; and the title of a record.
import texts from './chronicleMeet.json';

type Text = string[];

/** Who speaks, as far as its first words go. */
export type ChronicleMeetSet = keyof typeof texts.sets;
export type ChronicleMeetStage = 'ask' | 'name' | 'again';
export type ChronicleMeetCall = keyof typeof texts.calls;

/** {you}, {me}, {people}, {mission}, {cb}, {years}, {count}. */
export type ChronicleMeetWords = Partial<Record<'you' | 'me' | 'people' | 'mission' | 'cb' | 'years' | 'count', string>>;

/** How many ways a set has to ask; `name` answers in the same one. */
export function chronicleMeet_ways(set: ChronicleMeetSet): number {
  return texts.sets[set].ask.length;
}

export function chronicleMeet_line(set: ChronicleMeetSet, stage: ChronicleMeetStage, way: number, words: ChronicleMeetWords, l: number, origin = ''): string {
  const list = texts.sets[set][stage] as Text[];
  const text = chronicleMeet_fill(list[way % list.length][l], words);
  const from = stage === 'name' ? (texts.origins as Record<string, Text>)[origin]?.[l] : undefined;
  return from ? `${text}. ${from}` : text;
}

export function chronicleMeet_call(call: ChronicleMeetCall, words: ChronicleMeetWords, l: number): string {
  return chronicleMeet_fill(texts.calls[call][l], words);
}

/** "Mission Halley". */
export function chronicleMeet_mission(name: string, l: number): string {
  return chronicleMeet_fill(texts.mission[l], { mission: name });
}

/** What a record without a title of its own is called: "Black box". */
export function chronicleMeet_record(kind: string, l: number): string {
  return (texts.records as Record<string, Text>)[kind]?.[l] ?? '';
}

function chronicleMeet_fill(text: string, words: ChronicleMeetWords): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => words[key as keyof ChronicleMeetWords] ?? '');
}
