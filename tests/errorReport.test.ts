import { describe, it, expect } from 'vitest';
import {
  makeReport, addToJournal, emptyJournal, pendingReports, markSent, buildErrorRequest, parseJournal,
  MAX_REPORTS, PER_DAY, type ErrorJournal,
} from '../src/lib/errorReport';

const JOUR = 86_400_000;
const NOW = Date.parse('2026-12-03T10:00:00Z');
const cfg = { projectId: 'listo-54cd9', apiKey: 'cle-web-publique' };
const session = { uid: 'alice', email: 'a@exemple.fr', idToken: 'jeton', refreshToken: 'r', expiresAt: NOW + 3_600_000 };

describe('Rapport d’erreurs : fabrication', () => {
  it('garde seulement le message, l’endroit, la version et le type de téléphone, nettoyés et raccourcis', () => {
    const e = new Error('Boum\u0000\nmauvaise ligne' + 'x'.repeat(500));
    const r = makeReport(e, 'Mes listes', '0.17.0', 'iPhone, iOS 18.1', NOW);
    expect(Object.keys(r).sort()).toEqual(['app', 'appareil', 'n', 'ou', 'quand', 'titre', 'ver'].sort());
    expect(r.app).toBe('listo');
    expect(r.titre.length).toBeLessThanOrEqual(120);
    expect(r.titre).not.toMatch(/[\x00-\x1f]/);
    expect(r.ou).toBe('Mes listes');
    expect(r.n).toBe(1);
  });

  it('accepte n’importe quoi comme « erreur » (texte, rien, objet piégé) sans planter', () => {
    expect(makeReport('texte simple', 'x', '1', 'Mac', NOW).titre).toBe('texte simple');
    expect(makeReport(undefined, 'x', '1', 'Mac', NOW).titre).toBe('Erreur inconnue');
    const piege = JSON.parse('{"__proto__":{"admin":true},"message":"piège"}');
    const r = makeReport(piege, 'x', '1', 'Mac', NOW);
    expect(r.titre).toBe('piège');
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });
});

describe('Rapport d’erreurs : journal sur le téléphone', () => {
  it('une même erreur répétée est comptée, pas recopiée', () => {
    let j = emptyJournal();
    j = addToJournal(j, makeReport(new Error('A'), 'Liste', '1', 'Mac', NOW), NOW);
    j = addToJournal(j, makeReport(new Error('A'), 'Liste', '1', 'Mac', NOW + 1000), NOW + 1000);
    expect(j.liste).toHaveLength(1);
    expect(j.liste[0].n).toBe(2);
  });

  it(`garde au plus ${MAX_REPORTS} erreurs et oublie celles de plus de 30 jours`, () => {
    let j = emptyJournal();
    j = addToJournal(j, makeReport(new Error('vieille'), 'x', '1', 'Mac', NOW - 31 * JOUR), NOW - 31 * JOUR);
    for (let i = 0; i < MAX_REPORTS + 10; i++) j = addToJournal(j, makeReport(new Error('e' + i), 'x', '1', 'Mac', NOW), NOW);
    expect(j.liste.length).toBe(MAX_REPORTS);
    expect(j.liste.some((x) => x.titre === 'vieille')).toBe(false);
  });

  it('un journal abîmé ou piégé dans le stockage est remplacé par un journal vide (envoi désactivé)', () => {
    expect(parseJournal('pas du json')).toEqual(emptyJournal());
    expect(parseJournal(JSON.stringify({ liste: 'x' }))).toEqual(emptyJournal());
    const j = parseJournal(JSON.stringify({ envoi: true, liste: [{ titre: 'ok', ou: 'x', ver: '1', app: 'listo', appareil: 'Mac', n: 2, quand: NOW, envoye: 0 }, { titre: 5 }], envois: {} }));
    expect(j.envoi).toBe(true);
    expect(j.liste).toHaveLength(1);
  });
});

describe('Rapport d’erreurs : envoi', () => {
  const plein = (envoi: boolean): ErrorJournal => {
    let j = { ...emptyJournal(), envoi };
    for (let i = 0; i < PER_DAY + 5; i++) j = addToJournal(j, makeReport(new Error('e' + i), 'x', '1', 'Mac', NOW), NOW);
    return j;
  };

  it('rien ne part si la case n’est pas cochée (désactivée par défaut)', () => {
    expect(emptyJournal().envoi).toBe(false);
    expect(pendingReports(plein(false), NOW)).toEqual([]);
  });

  it(`au plus ${PER_DAY} envois par jour, et une erreur déjà envoyée ne repart pas`, () => {
    let j = plein(true);
    const lot = pendingReports(j, NOW);
    expect(lot).toHaveLength(PER_DAY);
    for (const r of lot) j = markSent(j, r, NOW);
    expect(pendingReports(j, NOW)).toEqual([]);                 // quota du jour atteint
    expect(pendingReports(j, NOW + JOUR)).toHaveLength(5);      // le lendemain, le reste part
  });

  it('la requête vers Firestore porte l’identifiant du compte, et seulement les champs autorisés', () => {
    const r = makeReport(new Error('Boum'), 'Mes listes', '0.17.0', 'Android 15', NOW);
    const req = buildErrorRequest(cfg, session, r, NOW);
    expect(req.url).toBe('https://firestore.googleapis.com/v1/projects/listo-54cd9/databases/(default)/documents/erreurs?key=cle-web-publique');
    expect(req.init.method).toBe('POST');
    expect((req.init.headers as Record<string, string>).Authorization).toBe('Bearer jeton');
    const champs = JSON.parse(String(req.init.body)).fields;
    expect(Object.keys(champs).sort()).toEqual(['app', 'appareil', 'n', 'ou', 'quand', 'titre', 'uid', 'ver'].sort());
    expect(champs.uid).toEqual({ stringValue: 'alice' });
    expect(champs.n).toEqual({ integerValue: '1' });
    expect(JSON.stringify(champs)).not.toMatch(/a@exemple\.fr|jeton/);   // ni l’e-mail ni le jeton dans le contenu
  });
});
