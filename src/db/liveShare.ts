import { db } from './db';
import { now } from './queue';
import { newId } from '../lib/id';
import type { RemoteItem } from '../lib/share/codec';
import type { ShoppingItem, ShoppingList } from '../types';

// Partage en direct (v0.18.0), côté téléphone : appliquer ce qui arrive d'en ligne, préparer ce qui doit partir.
// Règle de fusion : la version en ligne gagne, SAUF si j'ai un changement pas encore envoyé sur cet article
// (il part juste après et devient alors la version la plus récente pour tout le monde).
// Ce qui arrive d'en ligne n'est jamais remis dans la file d'envoi (sinon ça ferait un ping-pong sans fin).

export interface ShareMark { shareId: string; owner: boolean; code?: string; members?: number }

export async function markShared(listId: string, mark: ShareMark, cursor?: string) {
  await db.lists.update(listId, { shareId: mark.shareId, shareOwner: mark.owner, shareCode: mark.code, shareMembers: mark.members, shareCursor: cursor });
}

/** Le téléphone ne suit plus le partage ; la liste reste, comme une liste normale. */
export async function unmarkShared(listId: string) {
  await db.lists.update(listId, { shareId: undefined, shareOwner: undefined, shareCode: undefined, shareMembers: undefined, shareCursor: undefined });
}

export async function setMembers(listId: string, n: number) {
  const l = await db.lists.get(listId);
  if (l?.shareId && l.shareMembers !== n) await db.lists.update(listId, { shareMembers: n });
}

export async function setCursor(listId: string, cursor: string) {
  await db.lists.update(listId, { shareCursor: cursor });
}

export const sharedLists = async () => (await db.lists.toArray()).filter((l) => l.shareId && !l.deletedAt);

function fromRemote(r: RemoteItem, listId: string, t: number, old?: ShoppingItem): ShoppingItem {
  return {
    id: r.id, listId, name: r.name, category: r.category, quantity: r.quantity, unit: r.unit,
    estimatedPrice: r.estimatedPrice, note: r.note, isCompleted: r.isCompleted, order: r.order,
    createdAt: old?.createdAt ?? t, updatedAt: t, deletedAt: r.deleted ? (old?.deletedAt ?? t) : undefined,
  };
}

const sameContent = (a: ShoppingItem, b: ShoppingItem) =>
  (['name', 'category', 'quantity', 'unit', 'estimatedPrice', 'note', 'isCompleted', 'order'] as const).every((k) => a[k] === b[k])
  && Boolean(a.deletedAt) === Boolean(b.deletedAt);

/** Applique les articles reçus à la liste. Renvoie le nombre d'articles changés. Tout ou rien. */
export async function applyRemote(listId: string, remotes: RemoteItem[]): Promise<number> {
  return db.transaction('rw', db.items, db.syncQueue, async () => {
    let changed = 0;
    const t = now();
    for (const r of remotes) {
      const old = await db.items.get(r.id);
      if (old && old.listId !== listId) continue; // jamais toucher à une autre liste
      if (!old && r.deleted) continue;
      if (await db.syncQueue.where('recordId').equals(r.id).count()) continue; // mon changement passe d'abord
      const next = fromRemote(r, listId, t, old);
      if (old && sameContent(old, next)) continue;
      await db.items.put(next);
      changed++;
    }
    return changed;
  });
}

export interface OutgoingShare {
  shareId: string;
  listId: string;
  header?: Pick<ShoppingList, 'title' | 'color' | 'icon'>;
  items: ShoppingItem[];
  opIds: number[];
}

/** Ce qui doit partir, liste partagée par liste partagée ; « drop » = changements inutiles (listes non partagées). */
export async function collectOutgoing(): Promise<{ shares: OutgoingShare[]; drop: number[] }> {
  return db.transaction('r', db.syncQueue, db.lists, db.items, async () => {
    const ops = await db.syncQueue.toArray();
    const byList = new Map<string, OutgoingShare>();
    const drop: number[] = [];
    const lists = new Map((await db.lists.toArray()).map((l) => [l.id, l]));
    for (const op of ops) {
      if (op.id === undefined) continue;
      let list: ShoppingList | undefined;
      let item: ShoppingItem | undefined;
      if (op.table === 'items') {
        item = await db.items.get(op.recordId);
        list = item && lists.get(item.listId);
      } else if (op.table === 'lists') {
        list = lists.get(op.recordId);
      }
      if (!list?.shareId || list.deletedAt) { drop.push(op.id); continue; }
      let out = byList.get(list.id);
      if (!out) { out = { shareId: list.shareId, listId: list.id, items: [], opIds: [] }; byList.set(list.id, out); }
      out.opIds.push(op.id);
      if (item) out.items.push(item);
      else out.header = { title: list.title, color: list.color, icon: list.icon };
    }
    return { shares: [...byList.values()], drop };
  });
}

export async function dropOps(ids: number[]) {
  if (ids.length) await db.syncQueue.bulkDelete(ids);
}

/** Crée d'un coup la liste rejointe et ses articles (tout ou rien), sans rien remettre dans la file d'envoi. */
export async function createListFromLive(
  header: Pick<ShoppingList, 'title' | 'color' | 'icon'>, remotes: RemoteItem[], mark: ShareMark, cursor?: string,
): Promise<ShoppingList> {
  return db.transaction('rw', db.lists, db.items, async () => {
    const t = now();
    const list: ShoppingList = {
      id: newId(), title: header.title, color: header.color, icon: header.icon, createdAt: t, updatedAt: t,
      sortMode: 'category', shareId: mark.shareId, shareOwner: mark.owner, shareCode: mark.code, shareMembers: mark.members, shareCursor: cursor,
    };
    await db.lists.add(list);
    for (const r of remotes) {
      if (r.deleted || (await db.items.get(r.id))) continue;
      await db.items.add(fromRemote(r, list.id, t));
    }
    return list;
  });
}

/** Le nom, la couleur ou l'icône changés par quelqu'un d'autre (sauf si j'ai moi-même un changement en attente). */
export async function applyHeader(listId: string, h: Pick<ShoppingList, 'title' | 'color' | 'icon'>): Promise<boolean> {
  return db.transaction('rw', db.lists, db.syncQueue, async () => {
    const l = await db.lists.get(listId);
    if (!l || (l.title === h.title && l.color === h.color && (l.icon ?? 'basket') === (h.icon ?? 'basket'))) return false;
    if (await db.syncQueue.where('recordId').equals(listId).count()) return false;
    await db.lists.update(listId, { title: h.title, color: h.color, icon: h.icon });
    return true;
  });
}

/** Juste après la mise en ligne : ces changements sont déjà partis, inutile de les renvoyer. */
export async function forgetSent(recordIds: string[], before: number) {
  const ids = new Set(recordIds);
  await db.syncQueue.filter((op) => ids.has(op.recordId) && op.at <= before).delete();
}
