import { describe, it, expect } from 'vitest';
import { newShareCode, newShareId, buildInviteLink, readInviteLink } from '../src/lib/share/invite';
import { itemToFields, fieldsToRemote } from '../src/lib/share/codec';
import type { ShoppingItem } from '../src/types';

// Partage en direct (v0.18.0) : les pièces de calcul, sans réseau.

const APP = 'https://ryoths.github.io/Listo/';

describe('Lien d’invitation', () => {
  it('fabrique un code solide (32 caractères hexadécimaux) et un identifiant de 20 caractères, jamais deux fois les mêmes', () => {
    const codes = new Set(Array.from({ length: 50 }, newShareCode));
    expect(codes.size).toBe(50);
    for (const c of codes) expect(c).toMatch(/^[0-9a-f]{32}$/);
    expect(newShareId()).toMatch(/^[A-Za-z0-9]{20}$/);
  });

  it('fait l’aller-retour, même collé au milieu d’un message', () => {
    const link = buildInviteLink(APP + '#ancien', 'AbCdEfGhIjKlMnOpQrSt', 'a'.repeat(32));
    expect(link).toBe(`${APP}#rejoindre=AbCdEfGhIjKlMnOpQrSt.${'a'.repeat(32)}`);
    expect(readInviteLink(`Viens sur ma liste : ${link} 🙂`)).toEqual({ pid: 'AbCdEfGhIjKlMnOpQrSt', code: 'a'.repeat(32) });
  });

  it('refuse les liens abîmés ou piégés', () => {
    expect(readInviteLink(APP)).toBeNull();
    expect(readInviteLink(`${APP}#rejoindre=court.${'a'.repeat(32)}`)).toBeNull();
    expect(readInviteLink(`${APP}#rejoindre=AbCdEfGhIjKlMnOpQrSt.${'g'.repeat(32)}`)).toBeNull();
    expect(readInviteLink(`${APP}#rejoindre=../../admins/x.${'a'.repeat(32)}`)).toBeNull();
    expect(readInviteLink(`${APP}#rejoindre=AbCdEfGhIjKlMnOpQrSt.${'a'.repeat(31)}`)).toBeNull();
  });
});

const item: ShoppingItem = {
  id: '0b8e1f6a-1111-4222-8333-444455556666', listId: 'L1', name: 'Lait', category: 'dairy', quantity: 2, unit: 'L',
  estimatedPrice: 3.2, note: 'bio', isCompleted: true, createdAt: 5, order: 3, updatedAt: 9,
};

describe('Article ⇄ fiche en ligne', () => {
  it('traduit un article en champs Firestore courts (sans la date : c’est le serveur qui la met)', () => {
    expect(itemToFields(item, 'uid1')).toEqual({
      n: { stringValue: 'Lait' }, q: { doubleValue: 2 }, u: { stringValue: 'L' }, r: { stringValue: 'dairy' },
      no: { stringValue: 'bio' }, p: { doubleValue: 3.2 }, k: { booleanValue: true }, o: { doubleValue: 3 },
      s: { booleanValue: false }, par: { stringValue: 'uid1' },
    });
    const sans = itemToFields({ ...item, unit: undefined, note: undefined, estimatedPrice: undefined, deletedAt: 4 }, 'u');
    expect(sans.u).toEqual({ stringValue: '' });
    expect(sans.no).toEqual({ stringValue: '' });
    expect(sans).not.toHaveProperty('p');
    expect(sans.s).toEqual({ booleanValue: true });
  });

  it('relit une fiche en ligne (aller-retour)', () => {
    const doc = {
      name: `projects/x/databases/(default)/documents/partages/P/articles/${item.id}`,
      fields: { ...itemToFields(item, 'uid1'), m: { timestampValue: '2026-12-04T10:00:00.123456Z' } },
    };
    expect(fieldsToRemote(doc)).toEqual({
      id: item.id, name: 'Lait', category: 'dairy', quantity: 2, unit: 'L', estimatedPrice: 3.2, note: 'bio',
      isCompleted: true, order: 3, deleted: false, m: '2026-12-04T10:00:00.123456Z',
    });
    // Firestore renvoie les nombres entiers en « integerValue » (texte)
    const entier = { ...doc, fields: { ...doc.fields, q: { integerValue: '4' } } };
    expect(fieldsToRemote(entier)?.quantity).toBe(4);
  });

  it('ne fait jamais confiance à une fiche abîmée ou piégée', () => {
    const base = { name: `x/articles/${item.id}`, fields: { ...itemToFields(item, 'u'), m: { timestampValue: '2026-12-04T10:00:00Z' } } };
    const avec = (f: object) => fieldsToRemote({ ...base, fields: { ...base.fields, ...f } });
    expect(fieldsToRemote({ name: 'x/articles/__proto__', fields: base.fields })).toBeNull();
    expect(fieldsToRemote({ name: 'x/articles/a b', fields: base.fields })).toBeNull();
    expect(fieldsToRemote(null)).toBeNull();
    expect(avec({ n: { stringValue: '' } })).toBeNull();
    expect(avec({ n: { integerValue: '3' } })).toBeNull();
    expect(avec({ m: { stringValue: 'demain' } })).toBeNull();
    expect(avec({ n: { stringValue: 'x'.repeat(200) } })?.name).toHaveLength(80);
    expect(avec({ r: { stringValue: 'constructor' } })?.category).toBe('other');
    expect(avec({ u: { stringValue: 'tonne' } })?.unit).toBeUndefined();
    expect(avec({ q: { doubleValue: -5 } })?.quantity).toBe(1);
    expect(avec({ q: { stringValue: 'NaN' } })?.quantity).toBe(1);
    expect(avec({ p: { doubleValue: -1 } })?.estimatedPrice).toBeUndefined();
    expect(avec({ no: { stringValue: '' } })?.note).toBeUndefined();
    expect(avec({ k: { stringValue: 'true' } })?.isCompleted).toBe(false);
  });
});
