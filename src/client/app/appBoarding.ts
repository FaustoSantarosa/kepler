// @file From the waiting room into the flight: everyone boards, the ship takes off, the picture goes black, the flight starts and loads. Then the robot's introduction (appIntro).
//
// Each browser plays it on its own once the crew takes off; nothing waits for the others. appSession starts it.
import { renderWaitingRoom_CONFIG } from '../render/renderWaitingRoom';
import { curtainScreen_close, curtainScreen_remove } from '../ui/curtainScreen';
import { menuScreen_showNothing } from '../ui/menuScreen';
import { appWaitingRoom_board, appWaitingRoom_close } from './appWaitingRoom';

let boarding = false;
/** The flight about to be loaded came from a boarding: it is behind the black. */
let arrives = false;
let timer = 0;

export function appBoarding_isOn(): boolean {
  return boarding;
}

/** The crew of the waiting room boards; `start` begins the flight, under the black. */
export function appBoarding_start(start: () => void): void {
  appBoarding_cancel(false);
  boarding = true;
  menuScreen_showNothing();
  const appBoarding_shut = (): void => {
    window.clearTimeout(timer);
    curtainScreen_close(renderWaitingRoom_CONFIG.lift.fadeSeconds, () => {
      appWaitingRoom_close();
      boarding = false;
      arrives = true;
      start();
    });
  };
  // A tab in the background gets no frames, so nobody would ever get in: then the time limit ends it.
  let shut = false;
  const appBoarding_once = (): void => {
    if (!shut) appBoarding_shut();
    shut = true;
  };
  timer = window.setTimeout(appBoarding_once, appWaitingRoom_board(appBoarding_once) * 1000);
}

/** The run is loaded: whether it came from a boarding. */
export function appBoarding_arrive(): boolean {
  const came = arrives;
  arrives = false;
  return came;
}

/** Left or stopped half way: no black. `room`: the waiting room goes too, if they were boarding. */
export function appBoarding_cancel(room = true): void {
  window.clearTimeout(timer);
  curtainScreen_remove();
  if (room && boarding) appWaitingRoom_close();
  boarding = arrives = false;
}
