import { describe, it, expect } from 'vitest';
import { recordError, sendPending, setReportsEnabled, reportsEnabled, ERRORS_KEY } from '../src/lib/errorSend';
import { parseJournal } from '../src/lib/errorReport';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const cfg = { projectId: 'listo-54cd9', apiKey: 'cle' };
const session = { uid: 'alice', email: 'a@exemple.fr', idToken: 'jeton', refreshToken: 'r', expiresAt: NOW + 3_600_000 };

function fauxStockage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
function fauxReseau(statut = 200) {
  const appels: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => { appels.push({ url, init }); return new Response('{}', { status: statut }); }) as unknown as typeof fetch;
  return { f, appels };
}
const base = (store: ReturnType<typeof fauxStockage>, f: typeof fetch, extra = {}) =>
  ({ store, cfg, session, fetch: f, online: true, now: NOW, version: '0.17.0', device: 'Mac', ...extra });

describe('Envoi des rapports d’erreurs', () => {
  it('note l’erreur sur le téléphone, mais n’envoie rien tant que la case n’est pas cochée', async () => {
    const st = fauxStockage(); const { f, appels } = fauxReseau();
    recordError(new Error('Boum'), 'Liste', base(st, f));
    expect(parseJournal(st.getItem(ERRORS_KEY)).liste).toHaveLength(1);
    expect(reportsEnabled(st)).toBe(false);
    expect(await sendPending(base(st, f))).toBe(0);
    expect(appels).toHaveLength(0);
  });

  it('case cochée + compte + réseau : envoie, puis ne renvoie pas la même erreur', async () => {
    const st = fauxStockage(); const { f, appels } = fauxReseau();
    setReportsEnabled(st, true);
    recordError(new Error('Boum'), 'Liste', base(st, f));
    expect(await sendPending(base(st, f))).toBe(1);
    expect(await sendPending(base(st, f))).toBe(0);
    expect(appels).toHaveLength(1);
    expect(JSON.parse(String(appels[0].init.body)).fields.titre).toEqual({ stringValue: 'Boum' });
  });

  it('sans compte ou sans réseau : rien ne part, rien n’est perdu', async () => {
    const st = fauxStockage(); const { f, appels } = fauxReseau();
    setReportsEnabled(st, true);
    recordError(new Error('Boum'), 'Liste', base(st, f));
    expect(await sendPending(base(st, f, { session: null }))).toBe(0);
    expect(await sendPending(base(st, f, { online: false }))).toBe(0);
    expect(appels).toHaveLength(0);
    expect(await sendPending(base(st, f))).toBe(1);  // plus tard, avec compte et réseau, elle part
  });

  it('si le serveur refuse ou si le réseau plante : aucune erreur levée, on réessaiera plus tard', async () => {
    const st = fauxStockage();
    setReportsEnabled(st, true);
    recordError(new Error('Boum'), 'Liste', base(st, fauxReseau().f));
    expect(await sendPending(base(st, fauxReseau(403).f))).toBe(0);
    const panne = (async () => { throw new Error('réseau coupé'); }) as unknown as typeof fetch;
    expect(await sendPending(base(st, panne))).toBe(0);
    expect(await sendPending(base(st, fauxReseau().f))).toBe(1);
  });

  it('le stockage qui refuse (navigation privée) ne fait jamais planter l’appli', async () => {
    const casse = { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('plein'); }, removeItem: () => {} };
    const { f } = fauxReseau();
    expect(() => recordError(new Error('Boum'), 'Liste', base(casse as never, f))).not.toThrow();
    expect(() => setReportsEnabled(casse as never, true)).not.toThrow();
    expect(reportsEnabled(casse as never)).toBe(false);
    await expect(sendPending(base(casse as never, f))).resolves.toBe(0);
  });
});
