import { LINK_KEY, readListLink } from '../../lib/listLink';
import { useHashLink } from './useHashLink';
import { ReceivedListSheet } from './ReceivedListSheet';

/** Branché une fois dans App : propose d'ajouter la liste quand LISTO s'ouvre par un lien « Ouvrir dans LISTO ». */
export function IncomingList() {
  const { value, clear } = useHashLink(LINK_KEY, readListLink, 'Ce lien de liste est illisible.');
  return <ReceivedListSheet shared={value} onClose={clear} />;
}
