import { ListPlus } from 'lucide-react';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { SharedListPreview } from './SharedListPreview';
import { useAddSharedList } from './useAddSharedList';
import { InstalledAppHint } from './InstalledAppHint';
import type { SharedList } from '../../lib/listLink';

/** Fenêtre « Liste reçue » : s'ouvre quand on touche le lien « Ouvrir dans LISTO » d'un message. */
export function ReceivedListSheet({ shared, onClose }: { shared: SharedList | null; onClose: () => void }) {
  return (
    <Sheet open={!!shared} onClose={onClose} title="Liste reçue">
      {shared && <ReceivedList shared={shared} onClose={onClose} />}
    </Sheet>
  );
}

function ReceivedList({ shared, onClose }: { shared: SharedList; onClose: () => void }) {
  const { add, busy } = useAddSharedList(onClose);
  return (
    <div className="space-y-4 pb-2">
      <p className="text-[15px] text-muted">On t'a envoyé cette liste. Tu veux l'ajouter à tes listes ?</p>
      <SharedListPreview shared={shared} />
      <Button className="w-full" disabled={busy} onClick={() => void add(shared)}>
        <ListPlus size={18} /> Ajouter à mes listes
      </Button>
      <InstalledAppHint what="la liste sera ajoutée" />
      <Button variant="ghost" className="w-full" onClick={onClose}>Non merci</Button>
    </div>
  );
}
