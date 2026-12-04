import { INVITE_KEY, readInviteLink } from '../../lib/share/invite';
import { useHashLink } from '../received/useHashLink';
import { JoinSheet } from './JoinSheet';

/** Branché une fois dans App : propose de rejoindre quand LISTO s'ouvre par un lien d'invitation au partage. */
export function IncomingInvite() {
  const { value, clear } = useHashLink(INVITE_KEY, readInviteLink, 'Ce lien d’invitation est abîmé : demande-en un nouveau.');
  return <JoinSheet invite={value} onClose={clear} />;
}
