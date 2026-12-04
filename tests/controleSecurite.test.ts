import { describe, it, expect } from 'vitest';
// @ts-expect-error : fichier JavaScript lu par Node dans GitHub (pas de types)
import { trouverSecrets, trouverEndroitsDangereux, trouverInvisibles, verdictAudit, verdictCsp } from '../scripts/securite-regles.mjs';

// Contrôle de sécurité automatique (lancé par GitHub avant chaque fusion et mise en ligne).
// On vérifie ici que chaque règle attrape bien ce qu'elle doit, et laisse passer le reste.

describe('1. Secrets', () => {
  it('attrape les vrais secrets', () => {
    const faux = ['sk-' + 'a'.repeat(24), 'sk_live_' + 'b'.repeat(10), 'AKIA' + 'C'.repeat(16), 'ghp_' + 'd'.repeat(36),
      '-----BEGIN ' + 'PRIVATE KEY-----', 'password = "' + 'motdepasse"'];
    for (const s of faux) expect(trouverSecrets(`const x = ${s};`), s).toHaveLength(1);
  });
  it('laisse passer le code normal et la clé publique Firebase', () => {
    expect(trouverSecrets("apiKey: 'AIzaSyD-publique', mot: 'skate', password: input.value")).toEqual([]);
  });
  it('un nom de message (INVALID_PASSWORD) n’est pas un mot de passe', () => {
    expect(trouverSecrets("  INVALID_PASSWORD: 'E-mail ou mot de passe incorrect',")).toEqual([]);
  });
  it('un faux mot de passe d’essai passe seulement s’il est marqué « securite:ok »', () => {
    const essai = "body: { password: 'motdepasse' }"; // securite:ok faux mot de passe d'essai (le test ajoute lui-même la marque plus bas)
    expect(trouverSecrets(essai)).toHaveLength(1);
    expect(trouverSecrets(essai + ' // securite:ok faux mot de passe d’essai')).toEqual([]);
  });
});

describe('3. Endroits dangereux', () => {
  it('attrape innerHTML, dangerouslySetInnerHTML, eval, new Function, document.write', () => {
    for (const s of ['el.innerHTML = x', 'el.outerHTML = x', 'el.insertAdjacentHTML("x", y)', '<div dangerouslySetInnerHTML={{ __html: x }} />',
      'eval(code)', 'new Function("a", b)', 'document.write(x)', 'setTimeout("alert(1)", 10)']) {
      expect(trouverEndroitsDangereux(s), s).toHaveLength(1);
    }
  });
  it('laisse passer textContent, setTimeout avec une fonction, et les commentaires', () => {
    expect(trouverEndroitsDangereux('el.textContent = x; setTimeout(() => go(), 10); // pas de innerHTML ici')).toEqual([]);
  });
});

describe('2. Dépendances (npm audit)', () => {
  const audit = (high: number, critical: number, moderate = 0) => ({ metadata: { vulnerabilities: { info: 0, low: 0, moderate, high, critical, total: high + critical + moderate } } });
  it('bloque dès une faille importante ou critique', () => {
    expect(verdictAudit(audit(1, 0)).ok).toBe(false);
    expect(verdictAudit(audit(0, 1)).ok).toBe(false);
  });
  it('laisse passer 0 importante / 0 critique (les modérées sont signalées)', () => {
    expect(verdictAudit(audit(0, 0))).toEqual({ ok: true, message: 'npm audit : 0 critique, 0 importante, 0 modérée' });
    expect(verdictAudit(audit(0, 0, 2))).toMatchObject({ ok: true, message: expect.stringContaining('2 modérée') });
  });
  it('un résultat illisible bloque (on ne conclut jamais « tout va bien » sans preuve)', () => {
    expect(verdictAudit({}).ok).toBe(false);
    expect(verdictAudit(null).ok).toBe(false);
  });
});

describe('6. CSP de la page construite', () => {
  const page = (csp: string) => `<head><meta charset="UTF-8" /><meta http-equiv="Content-Security-Policy" content="${csp}" /></head>`;
  it('accepte une règle stricte', () => {
    expect(verdictCsp(page("default-src 'self'; script-src 'self'; object-src 'none'")).ok).toBe(true);
  });
  it('bloque une page sans CSP, ou qui autorise du code « en ligne » ou eval', () => {
    expect(verdictCsp('<head></head>').ok).toBe(false);
    expect(verdictCsp(page("script-src 'self' 'unsafe-inline'")).ok).toBe(false);
    expect(verdictCsp(page("script-src 'self' 'unsafe-eval'")).ok).toBe(false);
    expect(verdictCsp(page("script-src *")).ok).toBe(false);
  });
});

describe('1 bis. Caractères invisibles (Trojan Source, GlassWorm, fausses variables)', () => {
  it('attrape chaque caractère invisible caché dans le code', () => {
    const caches = ['\u200B', '\u200C', '\u200E', '\u200F', '\u202A', '\u202E', '\u2060', '\u2066', '\u2069', '\u00AD',
      '\u3164', '\u115F', '\u1160', '\uFFA0', '\u180E', '\u034F', '\u061C', '\u2028', '\uFE00',
      '\u{E0001}', '\u{E0041}', '\u{E0100}', '\u{E01EF}'];
    for (const c of caches) {
      const trouve = trouverInvisibles(`const a = 1;\nconst b${c} = 2;`);
      expect(trouve, `U+${c.codePointAt(0)!.toString(16).toUpperCase()}`).toEqual([{ ligne: 2, type: expect.stringContaining('U+') }]);
    }
  });
  it('attrape le code caché en sélecteurs de variante (ruse GlassWorm), même après une lettre', () => {
    expect(trouverInvisibles('const s = `a\uFE0F\uFE0E\uFE0F`;')).toHaveLength(1);
    expect(trouverInvisibles('x\uFE0F')).toHaveLength(1);
  });
  it('attrape la marque d’ordre d’octets (BOM) au milieu d’un fichier', () => {
    expect(trouverInvisibles('a\uFEFFb')).toHaveLength(1);
  });
  it('laisse passer les emojis normaux, les espaces insécables français et la BOM en tout début', () => {
    const normal = ['⚙\uFE0F Réglages', '❤\uFE0F', '1\uFE0F\u20E3', '👨\u200D👩\u200D👧', '👍🏽', '🏳\uFE0F\u200D🌈',
      'Prix\u00A0:', 'l’instant\u202F!', '« liste »', '\uFEFFdébut'];
    for (const t of normal) expect(trouverInvisibles(t), t).toEqual([]);
  });
  it('attrape une liaison invisible (ZWJ) qui ne relie pas deux emojis', () => {
    expect(trouverInvisibles('const a\u200Db = 1;')).toHaveLength(1);
  });
});
