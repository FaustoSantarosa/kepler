// @file The waiting room as this browser's member sees it: who is in, what they may edit, the launch button or whom they wait for.
import { crewColors_ROBOT, crewColors_of } from '../../shared/crewColors';
import type { ProtocolRoomState } from '../../shared/protocol';
import { renderQuality_mode } from '../render/renderQuality';
import { uiText_t } from '../ui/uiText';
import type { WaitingScreenView } from '../ui/waitingScreen';
import { appSave_isMissing, appSave_seatToken } from './appSave';
import { appStart_crewSeed } from './appStart';
import { urlFlags_roomLink, urlFlags_seatLink } from './urlFlags';

/** What the waiting room shows this member (`myId`). */
export function appCrewView_of(crew: ProtocolRoomState, myId: string): WaitingScreenView {
  const iAmHost = crew.hostId === myId;
  const alone = crew.members.length === 1;
  const saveMissing = appSave_isMissing(crew);
  const everyoneNamed = crew.members.every((m) => m.name !== null);
  const hostName = crew.members.find((m) => m.id === crew.hostId)?.name ?? uiText_t('theHost');
  const me = crew.members.find((m) => m.id === myId);
  return {
    link: urlFlags_roomLink(crew.roomId),
    myName: me?.name ?? null,
    robot: { name: crew.robotName, color: crewColors_ROBOT },
    members: crew.members.map((m, seat) => ({
      id: m.id,
      name: m.name,
      color: crewColors_of(seat, -1),
      online: m.online,
      canMakeHost: iAmHost && m.id !== myId && m.online && m.name !== null,
      seatLink: iAmHost && !m.online && appSave_seatToken(m.id) ? urlFlags_seatLink(crew.roomId, appSave_seatToken(m.id) ?? '') : null,
    })),
    crewName: crew.crewName,
    difficulty: crew.difficulty,
    seed: appStart_crewSeed(crew),
    quality: renderQuality_mode(),
    canNameRobot: iAmHost,
    canEditCrew: iAmHost && !crew.loaded,
    loaded: crew.loaded,
    launch: iAmHost ? { label: uiText_t(saveMissing ? 'saveMissing' : alone ? 'flySolo' : 'takeOff'), enabled: !saveMissing && crew.robotName !== '' && (alone || everyoneNamed) } : null,
    note: {
      text: me?.name === null ? uiText_t('confirmToJoin') : !iAmHost ? uiText_t('waitingFor', { name: hostName }) : crew.robotName ? '' : uiText_t('robotNeeded'),
      needed: me?.name === null || iAmHost,
    },
  };
}
