// @file Browser entry point: loads the styles and starts the app session.
import '@fontsource/noto-sans/300.css';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans/800.css';
import '@fontsource/noto-sans/900.css';
import './style.css';
import '../ui/dialogBox.css';
import '../ui/speechBubble.css';
import { appSession_start } from './appSession';
import { appBench_expose } from './appBench';
import { appCrash_start } from './appCrash';
import { appMusic_start } from './appMusic';
import { dialogBox_apply } from '../ui/dialogBox';
import { speechBubble_apply } from '../ui/speechBubble';
import { urlFlags_read } from './urlFlags';

function main_start(): void {
  appCrash_start();
  dialogBox_apply();
  speechBubble_apply();
  const world = document.getElementById('world');
  const ui = document.getElementById('ui');
  if (!world || !ui) throw new Error('index.html must contain #world and #ui');
  // Always visible, on every screen: which pushed version this is.
  const version = document.createElement('div');
  version.className = 'version';
  // typeof: a watch build started before vite.config.ts defined it has no version ("v?") instead of crashing.
  version.textContent = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?'}`;
  document.body.append(version);
  void appSession_start(world, ui);
  appMusic_start();
  if (urlFlags_read().bench) appBench_expose(); // &bench: window.kepler_bench() measures the frame cost
}

main_start();
