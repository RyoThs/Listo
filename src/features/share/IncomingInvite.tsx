import { useIncomingInvite } from './useIncomingInvite';
import { JoinSheet } from './JoinSheet';

/** Branché une fois dans App : propose de rejoindre quand LISTO s'ouvre par un lien d'invitation. */
export function IncomingInvite() {
  const { invite, clear } = useIncomingInvite();
  return <JoinSheet invite={invite} onClose={clear} />;
}
