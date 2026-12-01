// Sécurité (audit du 2026-11-29) : règle CSP, lien géant, image d'un faux site.
import { describe, it, expect } from 'vitest';
import viteConfig from '../vite.config.ts?raw';
import { CSP, ajouterCsp } from '../src/lib/csp';
import { readListLink, ListLinkError } from '../src/lib/listLink';
import { parseMeal } from '../src/lib/recipes/mealdb';
import { getListIcon } from '../src/lib/listIcons';

const regle = (nom: string) => (CSP.split(';').map((r) => r.trim()).find((r) => r.startsWith(nom + ' ')) ?? '').split(/\s+/).slice(1);

describe('Règle de sécurité CSP', () => {
  it('n’accepte que le code de l’appli, aucun plugin, aucun formulaire externe', () => {
    for (const r of ["default-src 'self'", "script-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"]) expect(CSP).toContain(r);
    expect(regle('script-src')).toEqual(["'self'"]);
  });

  it('ne se connecte qu’aux services dont LISTO a besoin', () => {
    expect(regle('connect-src').sort()).toEqual([
      "'self'",
      'https://firestore.googleapis.com',
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
      'https://world.openfoodfacts.org',
      'https://www.themealdb.com',
    ].sort());
    expect(regle('img-src')).toContain('https://www.themealdb.com');
  });

  it('est ajoutée à la page construite, juste après le charset', () => {
    const html = '<html><head>\n    <meta charset="UTF-8" />\n  <title>x</title></head></html>';
    const avec = ajouterCsp(html);
    expect(avec).toContain(`<meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    expect(avec.indexOf('charset')).toBeLessThan(avec.indexOf('Content-Security-Policy'));
    expect(viteConfig).toMatch(/transformIndexHtml: ajouterCsp/);
  });
});

describe('Lien « Ouvrir dans LISTO » géant', () => {
  it('un lien démesuré est refusé avec un message clair, sans être décodé', () => {
    const geant = 'https://ryoths.github.io/Listo/#liste=' + 'A'.repeat(300_000);
    expect(() => readListLink(geant)).toThrow(ListLinkError);
    expect(() => readListLink(geant)).toThrow(/trop long/);
  });
});

describe('Image de recette', () => {
  const plat = (image: string) => parseMeal({ idMeal: '52772', strMeal: 'Teriyaki Chicken', strIngredient1: 'Chicken', strMeasure1: '1', strMealThumb: image });
  it('refuse une image venant d’un faux site qui imite TheMealDB', () => {
    expect(plat('https://evilthemealdb.com/images/x.jpg')?.image).toBeUndefined();
    expect(plat('https://themealdb.com.pirate.example/x.jpg')?.image).toBeUndefined();
  });
  it('accepte une vraie image de TheMealDB', () => {
    expect(plat('https://www.themealdb.com/images/media/meals/x.jpg')?.image).toBe('https://www.themealdb.com/images/media/meals/x.jpg/preview');
  });
});

describe('Lien piégé : noms spéciaux de JavaScript (attaque du 2026-12-01)', () => {
  const lienAvecIcone = (icone: string) => {
    const json = JSON.stringify({ v: 1, t: 'Piege', c: '#5B8C6E', i: icone, a: [['Pain', 1, '', 'bakery']] });
    return '#liste=' + btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])('icône « %s » remplacée par le panier', (icone) => {
    expect(readListLink(lienAvecIcone(icone))?.icon).toBe('basket');
  });

  it.each(['__proto__', 'constructor', 'valueOf'])('getListIcon(« %s ») donne l’icône par défaut', (icone) => {
    expect(getListIcon(icone)).toBe(getListIcon('basket'));
  });
});
