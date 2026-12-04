import { Users } from 'lucide-react';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { InstalledAppHint } from '../received/InstalledAppHint';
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
      <InstalledAppHint what="la liste sera rejointe" />
      <Button variant="ghost" className="w-full" onClick={onClose}>Non merci</Button>
    </div>
  );
}
