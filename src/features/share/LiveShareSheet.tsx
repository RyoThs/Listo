import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Users, Send, LogOut, Trash2 } from 'lucide-react';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { db } from '../../db/db';
import { inviteLinkFor, memberCount } from '../../lib/share/engine';
import { shareDeps } from '../../lib/share/live';
import { membersLabel } from '../../lib/share/messages';
import { reportError } from '../../lib/errors';
import { useShareActions } from './useShareActions';
import type { ShoppingList } from '../../types';

/** Fenêtre « Partage en direct » d'une liste : partager, inviter, arrêter, supprimer pour tout le monde. */
export function LiveShareSheet({ open, listId, onClose }: { open: boolean; listId: string; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Partage en direct">
      <LiveShare listId={listId} onClose={onClose} />
    </Sheet>
  );
}

function LiveShare({ listId, onClose }: { listId: string; onClose: () => void }) {
  const list = useLiveQuery(async () => (await db.lists.get(listId)) ?? null, [listId]);
  if (!list) return null;
  return list.shareId ? <Shared list={list} onClose={onClose} /> : <NotShared list={list} />;
}

function NotShared({ list }: { list: ShoppingList }) {
  const { start, busy } = useShareActions();
  return (
    <div className="space-y-4 pb-2">
      <p className="flex gap-3 text-[15px]">
        <Users size={22} className="mt-0.5 shrink-0 text-sage" />
        <span>Toute la famille voit <strong>la même liste</strong> : un article ajouté ou coché apparaît chez les autres en quelques secondes.</span>
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        <li>Pas de compte ni d’e-mail : tu envoies un lien d’invitation par message.</li>
        <li>Toute personne qui a le lien peut voir et modifier la liste : envoie-le seulement à tes proches.</li>
        <li>Les articles de cette liste sont rangés en ligne chez Google Firebase (Europe). Tes autres listes restent sur ton téléphone.</li>
        <li>Sans réseau, tu continues normalement : tout part au retour de la connexion.</li>
      </ul>
      <Button className="w-full" disabled={busy} onClick={() => void start(list.id, list.title)}>
        <Send size={18} /> {busy ? 'Création du lien…' : 'Partager et inviter'}
      </Button>
    </div>
  );
}

function Shared({ list, onClose }: { list: ShoppingList; onClose: () => void }) {
  const { invite, stop, removeAll, busy } = useShareActions();
  const [confirm, setConfirm] = useState<'stop' | 'delete' | null>(null);
  const sendLink = async () => {
    const d = shareDeps();
    const link = d && (await inviteLinkFor(list.id, d));
    if (link) await invite(list.title, link);
  };
  const confirmThen = (what: 'stop' | 'delete', action: () => Promise<unknown>) => {
    if (confirm !== what) return setConfirm(what);
    onClose();
    void action();
  };
  return (
    <div className="space-y-3 pb-2">
      <p className="flex gap-3 rounded-2xl bg-sage/10 p-3 text-[15px]">
        <Users size={22} className="mt-0.5 shrink-0 text-sage" />
        <span>Cette liste est partagée en direct. Les changements de chacun arrivent chez tous en quelques secondes.</span>
      </p>
      <MembersCount listId={list.id} />
      <Button className="w-full" disabled={busy} onClick={() => void sendLink()}>
        <Send size={18} /> Inviter quelqu’un
      </Button>
      <Button variant={confirm === 'stop' ? 'danger' : 'outline'} className="w-full" disabled={busy}
        onClick={() => confirmThen('stop', () => stop(list.id))}>
        <LogOut size={18} /> {confirm === 'stop' ? 'Toucher encore pour arrêter' : 'Arrêter le partage sur ce téléphone'}
      </Button>
      {list.shareOwner && (
        <Button variant={confirm === 'delete' ? 'danger' : 'danger-ghost'} className="w-full" disabled={busy}
          onClick={() => confirmThen('delete', () => removeAll(list.id))}>
          <Trash2 size={18} /> {confirm === 'delete' ? 'Toucher encore : supprimer pour tous' : 'Supprimer pour tout le monde'}
        </Button>
      )}
      <p className="text-xs text-muted">
        Arrêter ou supprimer garde ta copie de la liste sur ce téléphone. « Supprimer pour tout le monde » efface la liste en ligne : les autres gardent aussi leur copie, mais elle n’est plus partagée.
      </p>
    </div>
  );
}

/** « 3 personnes dans cette liste » : lu une fois à l'ouverture de la fenêtre (pas en continu, pour économiser les lectures). */
function MembersCount({ listId }: { listId: string }) {
  const [text, setText] = useState('Combien de personnes… ');
  useEffect(() => {
    let alive = true;
    const d = shareDeps();
    if (!d) return;
    memberCount(listId, d)
      .then((n) => { if (alive) setText(n === null ? '' : membersLabel(n)); })
      .catch((e) => { reportError(e, 'partage : nombre de personnes'); if (alive) setText('Nombre de personnes indisponible (réseau ?)'); });
    return () => { alive = false; };
  }, [listId]);
  if (!text) return null;
  return <p role="status" aria-label="Personnes dans la liste" className="text-center text-sm font-medium text-muted">👥 {text}</p>;
}
