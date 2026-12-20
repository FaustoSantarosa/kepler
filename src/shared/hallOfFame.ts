// @file The hall of fame shown on the start screen: the best crew so far. The developer edits this by hand.
//
// One entry only, shown as "CREW NAME - MINUTES" with the player names below. No date.
// To update: replace the entry (or set it to null to hide the hall of fame) and deploy.

export interface HallOfFameEntry {
  crewName: string;
  minutes: number;
  players: string[];
}

export const hallOfFame_ENTRY: HallOfFameEntry | null = null;
