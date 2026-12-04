import { Info } from 'lucide-react';
import { isStandalone } from '../../lib/device';

/**
 * Encadré pour l'iPhone : un lien touché dans un message s'ouvre dans Safari, qui ne voit pas les listes de l'appli
 * posée sur l'écran d'accueil. On explique comment passer par « Coller une liste reçue ». Rien dans l'appli installée.
 */
export function InstalledAppHint({ what }: { what: string }) {
  if (isStandalone()) return null;
  return (
    <p className="flex gap-2 rounded-2xl bg-[#FBF0DC] p-3 text-sm text-[#7A5512]">
      <Info size={18} className="mt-0.5 shrink-0" />
      <span>
        Tu as LISTO sur ton écran d’accueil ? Ici, {what} dans le navigateur.
        Pour l’avoir dans l’appli : copie le message reçu, ouvre LISTO, touche « Nouvelle liste » puis « Coller une liste reçue ».
      </span>
    </p>
  );
}
