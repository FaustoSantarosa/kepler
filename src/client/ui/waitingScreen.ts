// @file The waiting room's dialog: crew name, robot name, players, difficulty, seed, graphics quality (each player's own), launch, link; one element per row. Shows what it is given; reports clicks.
import { config_CREW_NAME_MAX_LENGTH, config_NICKNAME_MAX_LENGTH } from '../../shared/config';
import { uiText_t } from './uiText';

export interface WaitingScreenActions {
  onConfirmName: (name: string) => void;
  onLaunch: () => void;
  onMakeHost: (memberId: string) => void;
  onLeave: () => void;
  /** Host: crew name, difficulty or robot name changed. */
  onSetCrew: (crewName: string, difficulty: number, robotName: string) => void;
  /** Host: the next flight's world, typed or (null) a random one. */
  onSetSeed: (seed: number | null) => void;
  /** This player's graphics quality, for this browser only. */
  onQuality: (quality: WaitingScreenView['quality']) => void;
  /** Copy a text and say so with `done`. */
  onCopy: (text: string, done: string) => void;
}

export interface WaitingScreenMember {
  id: string;
  /** null = not confirmed yet: shown as an empty slot. */
  name: string | null;
  /** The crew color (their suit's). */
  color: string;
  online: boolean;
  canMakeHost: boolean;
  /** Host of a loaded game: the link that gives this empty seat to its player. */
  seatLink: string | null;
}

export interface WaitingScreenView {
  link: string;
  /** null = this player still has to type and confirm a nickname. */
  myName: string | null;
  /** The crew robot, above the players ('' = the host has not named it yet). */
  robot: { name: string; color: string };
  members: WaitingScreenMember[];
  /** The host's launch button ("flight solo" / "take off"), or null for guests. */
  launch: { label: string; enabled: boolean } | null;
  /** The line under it (what is missing, or whom a guest waits for); '' = none. `needed`: something this player must do. */
  note: { text: string; needed: boolean };
  crewName: string;
  difficulty: number;
  /** The coming flight's world: its ship and robot stand behind the dialog. */
  seed: number;
  /** This player's graphics quality now. */
  quality: 'auto' | 'high' | 'low' | 'toaster';
  /** The host names the robot. */
  canNameRobot: boolean;
  /** The host edits the crew name, difficulty and seed (not in a loaded game). */
  canEditCrew: boolean;
  /** A loaded game: no plain crew link (only seat links). */
  loaded: boolean;
}

/** Names are sent this long after the last key typed (ms), so the launch button wakes up without leaving the field. */
const TYPING_MS = 250;
/** A seed waits longer: each one builds a ship and a robot. */
const SEED_TYPING_MS = 600;
const SEED_MAX = 0xffffffff;

/** Every row holds one element. The order of the rows is in dialogBox.config.json. */
const waitingScreen_template = (): string => `
  <h2>${uiText_t('crew')}</h2>
  <input data-item="crew" data-ref="crewTitle" placeholder="${uiText_t('crewName')}" aria-label="${uiText_t('crewName')}" maxlength="${config_CREW_NAME_MAX_LENGTH}" autocomplete="off" />
  <p class="line" data-item="crew" data-ref="crewShown"></p>
  <input class="edge" data-item="robot" data-ref="robot" placeholder="${uiText_t('robotName')}" aria-label="${uiText_t('robotName')}" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
  <p class="line edge" data-item="robot" data-ref="robotShown"></p>
  <form class="stack" data-item="name" data-ref="nameForm">
    <input data-ref="myName" placeholder="${uiText_t('yourNickname')}" aria-label="${uiText_t('yourNickname')}" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
    <button type="submit" data-ref="confirm">${uiText_t('confirm')}</button>
  </form>
  <ul class="crew-list" data-item="list" data-ref="members"></ul>
  <select data-item="difficulty" data-ref="difficulty" aria-label="${uiText_t('difficulty')}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}">${waitingScreen_difficulty(n)}</option>`).join('')}</select>
  <p class="line" data-item="difficulty" data-ref="difficultyShown"></p>
  <div class="row seed-row" data-item="seed" data-ref="seedRow"><label class="field">${uiText_t('seed')}<input data-ref="seed" inputmode="numeric" maxlength="10" autocomplete="off" /></label><button type="button" class="secondary" data-ref="randomSeed">${uiText_t('randomSeed')}</button></div>
  <p class="line" data-item="seed" data-ref="seedShown"></p>
  <select data-item="quality" data-ref="quality" aria-label="${uiText_t('quality')}"><option value="auto">${uiText_t('qualityAuto')}</option><option value="high">${uiText_t('qualityHigh')}</option><option value="low">${uiText_t('qualityLow')}</option><option value="toaster">${uiText_t('qualityToaster')}</option></select>
  <button type="button" data-item="launch" data-ref="launch"></button>
  <p data-item="note" data-ref="note"></p>
  <button type="button" class="secondary" data-item="copy" data-ref="copy">${uiText_t('copyLink')}</button>
  <button type="button" class="secondary" data-item="leave" data-ref="leave">${uiText_t('leaveCrew')}</button>
`;

let root: HTMLElement;
let actions: WaitingScreenActions;
let crewLink = '';
let typing = 0;
let typingSeed = 0;
/** The crew's seed as last shown. */
let seedNow = 0;

/** Adds the (hidden) dialog; menuScreen shows and hides it as its "crew" view. */
export function waitingScreen_mount(container: HTMLElement, handlers: WaitingScreenActions): void {
  actions = handlers;
  root = document.createElement('div');
  root.className = 'dialog';
  root.dataset.dialog = 'waiting';
  root.dataset.view = 'crew';
  root.hidden = true;
  root.innerHTML = waitingScreen_template();
  container.append(root);

  const myName = waitingScreen_get<HTMLInputElement>('myName');
  myName.addEventListener('input', () => (waitingScreen_get<HTMLButtonElement>('confirm').disabled = myName.value.trim() === ''));
  waitingScreen_get('nameForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (myName.value.trim()) actions.onConfirmName(myName.value.trim());
  });
  for (const ref of ['robot', 'crewTitle']) {
    waitingScreen_get(ref).addEventListener('input', () => {
      window.clearTimeout(typing);
      typing = window.setTimeout(waitingScreen_sendCrew, TYPING_MS);
    });
    waitingScreen_get(ref).addEventListener('change', waitingScreen_sendCrew);
  }
  waitingScreen_get('difficulty').addEventListener('change', waitingScreen_sendCrew);
  const seed = waitingScreen_get<HTMLInputElement>('seed');
  seed.addEventListener('input', () => {
    seed.value = seed.value.replace(/\D/g, '');
    window.clearTimeout(typingSeed);
    typingSeed = window.setTimeout(waitingScreen_sendSeed, SEED_TYPING_MS);
  });
  seed.addEventListener('change', waitingScreen_sendSeed);
  seed.addEventListener('blur', () => seed.value === '' && (seed.value = String(seedNow))); // left empty: the seed stays
  waitingScreen_get('randomSeed').addEventListener('click', () => {
    window.clearTimeout(typingSeed);
    actions.onSetSeed(null);
  });
  const quality = waitingScreen_get<HTMLSelectElement>('quality');
  quality.addEventListener('change', () => actions.onQuality(quality.value as WaitingScreenView['quality']));
  waitingScreen_get('copy').addEventListener('click', () => actions.onCopy(crewLink, uiText_t('linkCopied')));
  waitingScreen_get('launch').addEventListener('click', () => actions.onLaunch());
  waitingScreen_get('leave').addEventListener('click', () => actions.onLeave());
}

/** Can be called again on every crew change: what is being typed is kept. */
export function waitingScreen_show(view: WaitingScreenView, prefillName: string): void {
  crewLink = view.link;
  const nameForm = waitingScreen_get('nameForm');
  const myName = waitingScreen_get<HTMLInputElement>('myName');
  if (view.myName === null && (nameForm.hidden || root.hidden)) {
    myName.value = prefillName;
    myName.dispatchEvent(new Event('input'));
  }
  nameForm.hidden = view.myName !== null;

  const robot = waitingScreen_get<HTMLInputElement>('robot');
  robot.hidden = !view.canNameRobot;
  robot.classList.toggle('needed', view.robot.name === '');
  robot.style.setProperty('--edge', view.robot.color);
  const robotShown = waitingScreen_get('robotShown');
  robotShown.hidden = view.canNameRobot;
  robotShown.textContent = view.robot.name || uiText_t('robotUnnamed');
  robotShown.style.setProperty('--edge', view.robot.color);
  for (const ref of ['crewTitle', 'difficulty', 'seedRow']) waitingScreen_get(ref).hidden = !view.canEditCrew;
  for (const ref of ['crewShown', 'difficultyShown', 'seedShown']) waitingScreen_get(ref).hidden = view.canEditCrew;
  waitingScreen_fill(robot, view.robot.name);
  waitingScreen_fill(waitingScreen_get<HTMLInputElement>('crewTitle'), view.crewName);
  waitingScreen_fill(waitingScreen_get<HTMLSelectElement>('difficulty'), String(view.difficulty));
  waitingScreen_get('crewShown').textContent = view.crewName || uiText_t('unnamedCrew');
  waitingScreen_get('difficultyShown').textContent = `${waitingScreen_difficulty(view.difficulty)}${view.loaded ? ` (${uiText_t('savedGame')})` : ''}`;
  waitingScreen_fill(waitingScreen_get<HTMLSelectElement>('quality'), view.quality);
  seedNow = view.seed;
  waitingScreen_fill(waitingScreen_get<HTMLInputElement>('seed'), String(view.seed));
  waitingScreen_get('seedShown').textContent = `${uiText_t('seed')} ${view.seed}`;
  waitingScreen_get('copy').hidden = view.loaded;

  waitingScreen_get('members').replaceChildren(...view.members.map(waitingScreen_memberItem));

  const launch = waitingScreen_get<HTMLButtonElement>('launch');
  launch.hidden = view.launch === null;
  launch.textContent = view.launch?.label ?? '';
  launch.disabled = !view.launch?.enabled;
  const note = waitingScreen_get('note');
  note.hidden = view.note.text === '';
  note.textContent = view.note.text;
  note.classList.toggle('needed', view.note.needed);
}

/** "Difficulty 3"; 0 is the test level. */
function waitingScreen_difficulty(level: number): string {
  return `${uiText_t('difficulty')} ${level === 0 ? uiText_t('difficultyTest') : level}`;
}

function waitingScreen_sendCrew(): void {
  window.clearTimeout(typing);
  const crewTitle = waitingScreen_get<HTMLInputElement>('crewTitle');
  const difficulty = waitingScreen_get<HTMLSelectElement>('difficulty');
  actions.onSetCrew(crewTitle.value.trim(), Number(difficulty.value), waitingScreen_get<HTMLInputElement>('robot').value.trim());
}

function waitingScreen_sendSeed(): void {
  window.clearTimeout(typingSeed);
  const field = waitingScreen_get<HTMLInputElement>('seed');
  if (field.value === '') return;
  const seed = Math.min(SEED_MAX, Number(field.value));
  field.value = String(seed);
  if (seed !== seedNow) actions.onSetSeed(seed);
}

/** Sets a field unless the player is in it. */
function waitingScreen_fill(field: HTMLInputElement | HTMLSelectElement, value: string): void {
  if (document.activeElement !== field) field.value = value;
}

/** A player's row: the name, with their color on its edge. The host clicks it twice to hand over the host role, or once on an
 * empty seat of a loaded game to copy its link. textContent, never innerHTML: names are typed by other players. */
function waitingScreen_memberItem(member: WaitingScreenMember): HTMLLIElement {
  const item = document.createElement('li');
  const name = member.name ?? '';
  const link = member.seatLink;
  const row = document.createElement(member.canMakeHost || link ? 'button' : 'p');
  row.className = 'line edge';
  row.style.setProperty('--edge', member.color);
  row.classList.toggle('offline', !member.online && !link);
  row.textContent = link ? `${uiText_t('copySeat')}: ${name}` : name;
  if (link) row.addEventListener('click', () => actions.onCopy(link, uiText_t('seatCopied')));
  else if (member.canMakeHost) waitingScreen_askHost(row, member.id, name);
  item.append(row);
  return item;
}

/** The first click asks on the row itself, the second one does it; leaving the row takes the question back. */
function waitingScreen_askHost(row: HTMLElement, memberId: string, name: string): void {
  let asked = false;
  const waitingScreen_ask = (on: boolean): void => {
    asked = on;
    row.textContent = on ? `${uiText_t('makeHost')}: ${name}?` : name;
    row.classList.toggle('needed', on);
  };
  row.title = uiText_t('makeHost');
  row.addEventListener('click', () => (asked ? actions.onMakeHost(memberId) : waitingScreen_ask(true)));
  row.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && waitingScreen_ask(false)); // a finger leaves after every tap
  row.addEventListener('blur', () => waitingScreen_ask(false));
}

function waitingScreen_get<T extends HTMLElement = HTMLElement>(ref: string): T {
  const element = root.querySelector<T>(`[data-ref="${ref}"]`);
  if (!element) throw new Error(`waitingScreen: missing ${ref}`);
  return element;
}
