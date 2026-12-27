// @file The robot's introduction in this browser: shows the page the host is on (game/gameIntro) over the black, in this player's language, its first page fading in, and lifts the black when the game begins.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { crewColors_ROBOT, crewColors_of } from '../../shared/crewColors';
import { gameIntro_LIFT_TICKS, gameIntro_isDone } from '../game/gameIntro';
import { gameIntroCreatures_lines } from '../game/gameIntroCreatures';
import { gameIntroFacts_pages } from '../game/gameIntroFacts';
import { gameIntroText_page } from '../game/gameIntroText';
import type { GameState } from '../game/gameState';
import { inputKeys_bindings } from '../input/inputKeys';
import { curtainScreen_open, curtainScreen_shut, curtainScreen_under } from '../ui/curtainScreen';
import { introScreen_hide, introScreen_show } from '../ui/introScreen';
import { uiText_language, uiText_t } from '../ui/uiText';
import { appFlight_myId, appFlight_pulseKeys } from './appFlight';
import { urlFlags_read } from './urlFlags';

/** Seconds the robot's first message takes to fade in. */
const FADE_SECONDS = 1.2;

let dark = false;
/** Nothing of this introduction has been shown yet. */
let fresh = false;
/** The page being shown and what it says: worked out once per page. */
let page = { of: '', text: '', last: false, creatures: null as string[] | null };

/** The run is loaded: black over it, if it begins with an introduction or this browser comes from the waiting room. Returns whether it is black. */
export function appIntro_arrive(state: GameState, boarded: boolean): boolean {
  introScreen_hide();
  page.of = '';
  dark = boarded || state.header.intro !== 0;
  fresh = true;
  if (dark) curtainScreen_shut();
  return dark;
}

/** Each frame, null without a flight. */
export function appIntro_frame(state: GameState | null): void {
  const intro = state?.header.intro ?? 0;
  const paused = !!state?.header.paused;
  curtainScreen_under(dark && paused); // the pause menu is seen over the black
  if (state && dark && intro > 0 && !paused) appIntro_show(state, intro);
  else introScreen_hide();
  if (!state) dark = false; // whoever stopped the flight took the black away (appBoarding_cancel)
  if (!dark || intro > 0 || paused) return;
  dark = false;
  curtainScreen_open(gameIntro_LIFT_TICKS / config_TICK_RATE_HZ, () => undefined);
}

function appIntro_show(state: GameState, intro: number): void {
  const lang = uiText_language();
  const of = `${state.header.seed}/${intro}/${lang}`;
  if (page.of !== of) {
    page = { of, text: gameIntroText_page(state, intro, lang), last: intro >= gameIntroFacts_pages(state).length, creatures: urlFlags_read().info ? gameIntroCreatures_lines(state) : null };
  }
  introScreen_show({
    speaker: { name: state.robotName || uiText_t('tagRobot'), color: crewColors_ROBOT },
    text: page.text,
    label: uiText_t(page.last ? 'introStart' : 'introNext'),
    code: inputKeys_bindings().leftHand[0] ?? 'KeyJ',
    players: [...state.players.values()].map((p, seat) => ({ name: p.name, color: crewColors_of(seat, -1), done: gameIntro_isDone(state, seat), isYou: p.id === appFlight_myId() })),
    creatures: page.creatures,
  }, () => appFlight_pulseKeys(peerProtocol_KEY.leftHand), fresh ? FADE_SECONDS : 0);
  fresh = false;
}
