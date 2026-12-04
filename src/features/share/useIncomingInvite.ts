import { useEffect, useState } from 'react';
import { INVITE_KEY, readInviteLink } from '../../lib/share/invite';
import { useUI } from '../../stores/ui';

/**
 * Regarde si LISTO a été ouvert par un lien d'invitation (…/Listo/#rejoindre=…).
 * Le lien est effacé de la barre d'adresse tout de suite (recharger ne redemande pas).
 */
export function useIncomingInvite() {
  const showToast = useUI((s) => s.showToast);
  const [invite, setInvite] = useState<{ pid: string; code: string } | null>(null);
  useEffect(() => {
    const check = () => {
      if (!location.hash.includes(`${INVITE_KEY}=`)) return;
      const hash = location.hash;
      history.replaceState(history.state, '', location.pathname + location.search);
      const got = readInviteLink(hash);
      if (got) setInvite(got);
      else showToast('Ce lien d’invitation est abîmé : demande-en un nouveau.');
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [showToast]);
  return { invite, clear: () => setInvite(null) };
}
