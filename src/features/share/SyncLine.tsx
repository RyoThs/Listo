import { Users } from 'lucide-react';
import { useLiveState, useLiveSync } from '../../lib/share/live';
import { syncLabel } from '../../lib/share/messages';

/** Sous le titre d'une liste partagée : « Partagée · à jour ». Lance aussi la synchro régulière de cette liste. */
export function SyncLine({ listId, onOpen }: { listId: string; onOpen: () => void }) {
  useLiveSync(listId, true);
  const { status, at } = useLiveState();
  return (
    <button onClick={onOpen} aria-label="Partage en direct" data-status={status}
      className="mx-3 mb-2 flex items-center gap-1.5 text-left text-xs font-medium text-muted">
      <Users size={13} className={status === 'offline' || status === 'error' ? 'text-[#B07A1F]' : 'text-sage'} />
      <span>{syncLabel(status, at)}</span>
    </button>
  );
}
