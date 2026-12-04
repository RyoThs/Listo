import { freshSession, readSession, signInAnonymously, storeSession, type AuthConfig, type Session, type Store } from '../auth';
import { buildInviteLink, newShareCode, newShareId } from './invite';
import { countMembers, createShare, deleteShare, joinShare, leaveShare, pullItems, pushChanges, readHeader, ShareGoneError } from './api';
import { db } from '../../db/db';
import { getActiveItems } from '../../db/items';
import {
  applyHeader, applyRemote, collectOutgoing, createListFromLive, dropOps, forgetSent, markShared, setCursor, setMembers, sharedLists, unmarkShared,
} from '../../db/liveShare';
import type { ShoppingList } from '../../types';

// Le moteur du partage en direct (v0.18.0) : met une liste en ligne, fait entrer avec un lien, et synchronise
// (envoie mes changements, puis reçoit ceux des autres). Sans réseau, rien n'est perdu : la file d'attente garde tout.

export const SHARE_SESSION_KEY = 'listo-partage-session-v1';

export interface ShareDeps {
  cfg: AuthConfig;
  f: typeof fetch;
  store: Store;
  appUrl: string;
}

export type SyncStatus = 'idle' | 'ok' | 'offline' | 'error';
export interface SyncResult { status: SyncStatus; changed: number; removed: string[] }

/** Identité anonyme de ce téléphone pour le partage (créée la première fois, renouvelée toute seule). */
async function session(d: ShareDeps): Promise<Session> {
  const s = readSession(d.store, SHARE_SESSION_KEY);
  if (s) return freshSession(d.cfg, s, d.store, SHARE_SESSION_KEY, d.f);
  const n = await signInAnonymously(d.cfg, d.f);
  storeSession(d.store, SHARE_SESSION_KEY, n);
  return n;
}

async function getList(listId: string): Promise<ShoppingList> {
  const l = await db.lists.get(listId);
  if (!l || l.deletedAt) throw new Error('Liste introuvable');
  return l;
}

export async function inviteLinkFor(listId: string, d: ShareDeps): Promise<string | null> {
  const l = await db.lists.get(listId);
  return l?.shareId && l.shareCode ? buildInviteLink(d.appUrl, l.shareId, l.shareCode) : null;
}

/** Nombre de personnes dans la liste partagée (moi compris), ou null si elle n'est pas partagée. Lu seulement à la demande. */
export async function memberCount(listId: string, d: ShareDeps): Promise<number | null> {
  const l = await db.lists.get(listId);
  if (!l?.shareId) return null;
  const n = await countMembers(d.cfg, await session(d), l.shareId, d.f);
  await setMembers(listId, n);
  return n;
}

/** Met la liste en ligne et rend le lien d'invitation (déjà partagée = le même lien). */
export async function startSharing(listId: string, d: ShareDeps): Promise<string> {
  const existing = await inviteLinkFor(listId, d);
  if (existing) return existing;
  const list = await getList(listId);
  const s = await session(d);
  const pid = newShareId();
  const code = newShareCode();
  const startedAt = Date.now();
  const items = await getActiveItems(listId);
  await createShare(d.cfg, s, pid, code, { title: list.title, color: list.color, icon: list.icon }, items, d.f);
  await markShared(listId, { shareId: pid, owner: true, code, members: 1 });
  await forgetSent([listId, ...items.map((i) => i.id)], startedAt);
  return buildInviteLink(d.appUrl, pid, code);
}

/** Entre dans une liste partagée avec un lien d'invitation, et la crée sur ce téléphone (déjà là = la même). */
export async function joinFromInvite(invite: { pid: string; code: string }, d: ShareDeps): Promise<ShoppingList> {
  const already = (await sharedLists()).find((l) => l.shareId === invite.pid);
  if (already) return already;
  const s = await session(d);
  await joinShare(d.cfg, s, invite.pid, invite.code, d.f);
  const header = await readHeader(d.cfg, s, invite.pid, d.f);
  const { items, cursor } = await pullItems(d.cfg, s, invite.pid, undefined, d.f);
  const members = await countMembers(d.cfg, s, invite.pid, d.f);
  return createListFromLive(header, items, { shareId: invite.pid, owner: header.owner, code: invite.code, members }, cursor);
}

const isOffline = (e: unknown) => e instanceof TypeError || (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError'));

/**
 * Une synchronisation : j'envoie mes changements, puis je reçois ceux des autres.
 * `withHeader` relit aussi le nom/couleur/icône (moins souvent, pour économiser les lectures).
 * Ne lance jamais d'erreur : le résultat dit ce qui s'est passé.
 */
export async function syncShares(d: ShareDeps, opts: { listIds?: string[]; withHeader?: boolean } = {}): Promise<SyncResult> {
  const result: SyncResult = { status: 'ok', changed: 0, removed: [] };
  try {
    const out = await collectOutgoing();
    await dropOps(out.drop);
    const lists = (await sharedLists()).filter((l) => !opts.listIds || opts.listIds.includes(l.id) || out.shares.some((o) => o.listId === l.id));
    if (!lists.length) return { ...result, status: 'idle' };
    const s = await session(d);
    const goneIds = new Set<string>();
    const gone = async (l: Pick<ShoppingList, 'id' | 'title'>) => { await unmarkShared(l.id); goneIds.add(l.id); result.removed.push(l.title); };

    for (const o of out.shares) {
      try {
        await pushChanges(d.cfg, s, o.shareId, o.items, o.header, d.f);
        await dropOps(o.opIds);
      } catch (e) {
        if (!(e instanceof ShareGoneError)) throw e;
        await dropOps(o.opIds);
        const l = lists.find((x) => x.id === o.listId);
        if (l) await gone(l);
      }
    }
    for (const l of lists) {
      if (goneIds.has(l.id)) continue;
      try {
        if (opts.withHeader !== false) {
          const h = await readHeader(d.cfg, s, l.shareId!, d.f);
          if (await applyHeader(l.id, h)) result.changed++;
          await setMembers(l.id, await countMembers(d.cfg, s, l.shareId!, d.f)); // pastille de l'accueil
        }
        const { items, cursor } = await pullItems(d.cfg, s, l.shareId!, l.shareCursor, d.f);
        result.changed += await applyRemote(l.id, items);
        if (cursor && cursor !== l.shareCursor) await setCursor(l.id, cursor);
      } catch (e) {
        if (!(e instanceof ShareGoneError)) throw e;
        await gone(l);
      }
    }
    return result;
  } catch (e) {
    return { ...result, status: isOffline(e) ? 'offline' : 'error' };
  }
}

/** Ce téléphone ne suit plus la liste (elle continue pour les autres ; elle reste ici comme liste normale). */
export async function stopSharing(listId: string, d: ShareDeps) {
  const l = await getList(listId);
  if (l.shareId) {
    try { await leaveShare(d.cfg, await session(d), l.shareId, d.f); } catch (e) { if (!(e instanceof ShareGoneError)) throw e; }
  }
  await unmarkShared(listId);
}

/** Créatrice seulement : efface la liste en ligne pour tout le monde (la copie de ce téléphone reste). */
export async function deleteForEveryone(listId: string, d: ShareDeps) {
  const l = await getList(listId);
  if (l.shareId) {
    try { await deleteShare(d.cfg, await session(d), l.shareId, d.f); } catch (e) { if (!(e instanceof ShareGoneError)) throw e; }
  }
  await unmarkShared(listId);
}
