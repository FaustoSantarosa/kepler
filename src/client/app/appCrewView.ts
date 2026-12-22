// @file The waiting room as this browser's member sees it: who is in, what they may edit, the launch button or whom they wait for.
import type { ProtocolRoomState } from '../../shared/protocol';
import type { MenuScreenCrewView } from '../ui/menuScreen';
import { uiText_t } from '../ui/uiText';
import { appSave_seatToken } from './appSave';
import { urlFlags_roomLink, urlFlags_seatLink } from './urlFlags';

/** What the waiting room shows this member (`myId`). */
export function appCrewView_of(crew: ProtocolRoomState, myId: string): MenuScreenCrewView {
  const iAmHost = crew.hostId === myId;
  const alone = crew.members.length === 1;
  const everyoneNamed = crew.members.every((m) => m.name !== null);
  const hostName = crew.members.find((m) => m.id === crew.hostId)?.name ?? uiText_t('theHost');
  const me = crew.members.find((m) => m.id === myId);
  return {
    link: urlFlags_roomLink(crew.roomId),
    myName: me?.name ?? null,
    members: crew.members.map((m) => ({
      id: m.id,
      name: m.name,
      isHost: m.id === crew.hostId,
      isYou: m.id === myId,
      online: m.online,
      canMakeHost: iAmHost && m.id !== myId && m.online && m.name !== null,
      seatLink: iAmHost && !m.online && appSave_seatToken(m.id) ? urlFlags_seatLink(crew.roomId, appSave_seatToken(m.id) ?? '') : null,
    })),
    crewName: crew.crewName,
    difficulty: crew.difficulty,
    canEditCrew: iAmHost && !crew.loaded,
    loaded: crew.loaded,
    launch: iAmHost ? { label: uiText_t(alone ? 'flySolo' : 'takeOff'), enabled: alone || everyoneNamed } : null,
    waitingText: me?.name === null ? uiText_t('confirmToJoin') : uiText_t('waitingFor', { name: hostName }),
  };
}
