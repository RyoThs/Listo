import { useState } from 'react';
import { useUI } from '../../stores/ui';
import { reportError } from '../../lib/errors';
import { shareText } from '../../lib/shareText';
import { deleteForEveryone, joinFromInvite, startSharing, stopSharing } from '../../lib/share/engine';
import { shareDeps, syncNow } from '../../lib/share/live';
import { shareErrorMessage } from '../../lib/share/messages';

/** Les actions du partage en direct, avec un message clair si ça rate (aucune erreur silencieuse). */
export function useShareActions() {
  const { showToast, openList } = useUI();
  const [busy, setBusy] = useState(false);

  const run = async <T,>(where: string, task: (d: NonNullable<ReturnType<typeof shareDeps>>) => Promise<T>): Promise<T | undefined> => {
    const d = shareDeps();
    if (!d) { showToast('Le partage en direct n’est pas disponible ici'); return undefined; }
    setBusy(true);
    try {
      return await task(d);
    } catch (e) {
      reportError(e, where);
      showToast(shareErrorMessage(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  /** Envoie le lien par le menu Partager du téléphone (ou le copie). */
  const sendInvite = async (title: string, link: string) => {
    const r = await shareText(`Liste « ${title} »`, `🛒 Rejoins ma liste de courses « ${title} » sur LISTO (on la voit tous en direct) :\n${link}`);
    if (r === 'copied') showToast('Lien copié : colle-le dans ton message');
    if (r === 'failed') showToast('Impossible d’envoyer le lien');
  };

  return {
    busy,
    start: (listId: string, title: string) => run('partage : créer', async (d) => {
      const link = await startSharing(listId, d);
      showToast('Liste partagée ✓');
      await sendInvite(title, link);
      return link;
    }),
    invite: sendInvite,
    stop: (listId: string) => run('partage : arrêter', async (d) => {
      await stopSharing(listId, d);
      showToast('Partage arrêté sur ce téléphone : la liste reste ici');
    }),
    removeAll: (listId: string) => run('partage : supprimer pour tous', async (d) => {
      await deleteForEveryone(listId, d);
      showToast('Liste partagée supprimée pour tout le monde : ta copie reste ici');
    }),
    join: (invite: { pid: string; code: string }) => run('partage : rejoindre', async (d) => {
      const list = await joinFromInvite(invite, d);
      openList(list.id);
      showToast(`Tu as rejoint « ${list.title} » ✓`);
      void syncNow({ listIds: [list.id] });
      return list;
    }),
  };
}
