import { useEffect, useState } from 'react';
import { useUI } from '../../stores/ui';

/**
 * Regarde si LISTO a été ouvert par un lien « …/Listo/#<clé>=… » (liste reçue, invitation au partage…).
 * `read` vérifie le lien : il rend la donnée, ou lève une erreur dont le message est montré tel quel.
 * Le lien est effacé de la barre d'adresse tout de suite : recharger la page ne le relit pas une 2e fois.
 * Marche aussi quand LISTO était déjà ouvert (événement « hashchange »).
 */
export function useHashLink<T>(key: string, read: (hash: string) => T | null, badLinkMessage: string) {
  const showToast = useUI((s) => s.showToast);
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    const check = () => {
      if (!location.hash.includes(`${key}=`)) return;
      const hash = location.hash;
      history.replaceState(history.state, '', location.pathname + location.search);
      try {
        const got = read(hash);
        if (got) setValue(got);
        else showToast(badLinkMessage);
      } catch (e) {
        showToast(e instanceof Error && e.message ? e.message : badLinkMessage);
      }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [key, read, badLinkMessage, showToast]);

  return { value, clear: () => setValue(null) };
}
