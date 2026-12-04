import { CATEGORIES, DEFAULT_CATEGORY } from '../categories';
import { cleanNote } from '../note';
import type { ShoppingItem, Unit } from '../../types';

// Un article ⇄ sa fiche Firestore partagée (champs courts, voir firestore.rules).
// n nom · q quantité · u unité · r rayon · no note · p prix · k pris · o ordre · s supprimé · m date du serveur · par auteur

export type Fields = Record<string, Record<string, unknown>>;

/** Ce qu'on retient d'une fiche en ligne, vérifié et nettoyé. */
export interface RemoteItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit?: Unit;
  estimatedPrice?: number;
  note?: string;
  isCompleted: boolean;
  order: number;
  deleted: boolean;
  m: string;
}

const UNITS: Unit[] = ['unité', 'kg', 'g', 'L'];
const CATEGORY_IDS = new Set(CATEGORIES.map((c) => c.id));
export const ITEM_ID = /^[A-Za-z0-9-]{1,40}$/;
const TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?Z$/;
export const MAX_NAME = 80;

export function itemToFields(item: ShoppingItem, uid: string): Fields {
  const f: Fields = {
    n: { stringValue: item.name.slice(0, MAX_NAME) },
    q: { doubleValue: item.quantity },
    u: { stringValue: item.unit ?? '' },
    r: { stringValue: item.category },
    no: { stringValue: item.note ?? '' },
    k: { booleanValue: item.isCompleted },
    o: { doubleValue: item.order },
    s: { booleanValue: Boolean(item.deletedAt) },
    par: { stringValue: uid },
  };
  if (typeof item.estimatedPrice === 'number') f.p = { doubleValue: item.estimatedPrice };
  return f;
}

const own = (o: unknown, k: string): unknown =>
  o && typeof o === 'object' && Object.hasOwn(o, k) ? (o as Record<string, unknown>)[k] : undefined;

function text(f: unknown, k: string): string | undefined {
  const v = own(own(f, k), 'stringValue');
  return typeof v === 'string' ? v : undefined;
}
function num(f: unknown, k: string): number | undefined {
  const cell = own(f, k);
  const d = own(cell, 'doubleValue');
  const i = own(cell, 'integerValue');
  const n = typeof d === 'number' ? d : typeof i === 'string' ? Number(i) : NaN;
  return Number.isFinite(n) ? n : undefined;
}
const bool = (f: unknown, k: string) => own(own(f, k), 'booleanValue') === true;

/** Fiche Firestore → article vérifié, ou null si elle est inutilisable. */
export function fieldsToRemote(doc: unknown): RemoteItem | null {
  const path = own(doc, 'name');
  const f = own(doc, 'fields');
  if (typeof path !== 'string' || !f) return null;
  const id = path.slice(path.lastIndexOf('/') + 1);
  if (!ITEM_ID.test(id) || id === '__proto__') return null;
  const name = text(f, 'n')?.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  const m = own(own(f, 'm'), 'timestampValue');
  if (!name || typeof m !== 'string' || !TIMESTAMP.test(m)) return null;
  const r = text(f, 'r') ?? '';
  const u = text(f, 'u') as Unit;
  const q = num(f, 'q');
  const p = num(f, 'p');
  const out: RemoteItem = {
    id, name,
    category: CATEGORY_IDS.has(r) ? r : DEFAULT_CATEGORY,
    quantity: q !== undefined && q > 0 && q <= 100000 ? q : 1,
    isCompleted: bool(f, 'k'),
    order: num(f, 'o') ?? 0,
    deleted: bool(f, 's'),
    m,
  };
  if (UNITS.includes(u)) out.unit = u;
  if (p !== undefined && p >= 0 && p <= 100000) out.estimatedPrice = p;
  const note = cleanNote(text(f, 'no'));
  if (note) out.note = note;
  return out;
}
