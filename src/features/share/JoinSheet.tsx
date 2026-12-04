import { Users, Info } from 'lucide-react';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { isStandalone } from '../../lib/device';
import { useShareActions } from './useShareActions';

type Invite = { pid: string; code: string };

/** Fenêtre « Rejoindre une liste partagée » (lien d'invitation reçu, ou collé). */
export function JoinSheet({ invite, onClose }: { invite: Invite | null; onClose: () => void }) {
  return (
    <Sheet open={!!invite} onClose={onClose} title="Liste partagée">
      {invite && <Join invite={invite} onClose={onClose} />}
    </Sheet>
  );
}

function Join({ invite, onClose }: { invite: Invite; onClose: () => void }) {
  const { join, busy } = useShareActions();
  const go = async () => { if (await join(invite)) onClose(); };
  return (
    <div className="space-y-4 pb-2">
      <p className="flex gap-3 text-[15px]">
        <Users size={22} className="mt-0.5 shrink-0 text-sage" />
        <span>On t’invite sur une liste de courses partagée. Vous verrez tous la même liste, en direct.</span>
      </p>
      <p className="text-sm text-muted">Pas besoin de compte. La liste est rangée en ligne (Google Firebase, Europe) pour que chacun la voie.</p>
      <Button className="w-full" disabled={busy} onClick={() => void go()}>
        <Users size={18} /> {busy ? 'Connexion…' : 'Rejoindre la liste'}
      </Button>
      {!isStandalone() && (
        <p className="flex gap-2 rounded-2xl bg-[#FBF0DC] p-3 text-sm text-[#7A5512]">
          <Info size={18} className="mt-0.5 shrink-0" />
          <span>Tu as LISTO sur ton écran d’accueil ? Ici, la liste sera rejointe dans le navigateur. Pour l’avoir dans l’appli : copie le lien, ouvre LISTO, touche « Nouvelle liste » puis « Coller une liste reçue ».</span>
        </p>
      )}
      <Button variant="ghost" className="w-full" onClick={onClose}>Non merci</Button>
    </div>
  );
}
