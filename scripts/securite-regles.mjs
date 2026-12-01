// Règles du contrôle de sécurité automatique (règle de Yoann du 2026-11-29).
// Fichier sans dépendance : lu par Node dans GitHub (scripts/controle-securite.mjs) et par les tests (tests/controleSecurite.test.ts).

const SECRETS = [
  ['clé OpenAI / Anthropic', /sk-[A-Za-z0-9_-]{20,}/],
  ['clé Stripe', /sk_live_[A-Za-z0-9]+/],
  ['clé Amazon', /AKIA[0-9A-Z]{16}/],
  ['jeton GitHub', /ghp_[A-Za-z0-9]{30,}/],
  ['clé privée', /BEGIN (RSA |EC )?PRIVATE KEY/],
  // « password » seul (pas INVALID_PASSWORD) suivi d'un texte entre guillemets
  ['mot de passe écrit en clair', /(^|[^\w])password\s*[:=]\s*['"][^'"]+/i],
];
// (La clé « AIza… » de Firebase n'est pas un secret : elle est publique, la sécurité vient des règles de la base.)

const DANGEREUX = [
  ['innerHTML / outerHTML', /\.(inner|outer)HTML\s*=/],
  ['insertAdjacentHTML', /insertAdjacentHTML\s*\(/],
  ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
  ['eval', /(^|[^.\w])eval\s*\(/],
  ['new Function', /new\s+Function\s*\(/],
  ['document.write', /document\.write(ln)?\s*\(/],
  ['setTimeout/setInterval avec du texte', /set(Timeout|Interval)\s*\(\s*['"`]/],
];

/** Marque à mettre sur la ligne d'un faux secret d'essai, pour dire « vérifié, ce n'est pas un vrai ». */
const MARQUE_OK = 'securite:ok';

/** Les lignes qui contiennent un secret : [{ ligne, type }]. */
export function trouverSecrets(texte) {
  return chercher(texte, SECRETS, (l) => (l.includes(MARQUE_OK) ? '' : l));
}

/** Les lignes qui utilisent un endroit dangereux (les commentaires « // … » sont ignorés). */
export function trouverEndroitsDangereux(texte) {
  return chercher(texte, DANGEREUX, (l) => l.replace(/(^|\s)\/\/.*$/, ''));
}

function chercher(texte, regles, nettoyer) {
  const trouve = [];
  String(texte).split('\n').forEach((brute, i) => {
    const l = nettoyer(brute);
    for (const [type, motif] of regles) if (motif.test(l)) { trouve.push({ ligne: i + 1, type }); break; }
  });
  return trouve;
}

/** Résultat de `npm audit --json` : bloqué dès 1 faille importante ou critique, ou si le résultat est illisible. */
export function verdictAudit(json) {
  const v = json?.metadata?.vulnerabilities;
  if (!v || typeof v.high !== 'number' || typeof v.critical !== 'number') return { ok: false, message: 'npm audit : résultat illisible' };
  const message = `npm audit : ${v.critical} critique, ${v.high} importante, ${v.moderate ?? 0} modérée`;
  return { ok: v.critical === 0 && v.high === 0, message };
}

/** La page construite doit avoir une CSP stricte : code de l'appli seulement, rien « en ligne », pas d'eval. */
export function verdictCsp(html) {
  const m = /http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i.exec(String(html));
  if (!m) return { ok: false, message: 'CSP : absente de la page' };
  const script = (m[1].split(';').map((r) => r.trim()).find((r) => r.startsWith('script-src ')) ?? '').split(/\s+/).slice(1);
  const interdit = script.filter((s) => s === "'unsafe-inline'" || s === "'unsafe-eval'" || s === '*' || s === 'data:' || s === 'http:' || s === 'https:');
  if (!script.includes("'self'")) return { ok: false, message: "CSP : script-src sans 'self'" };
  if (interdit.length) return { ok: false, message: `CSP : script-src trop large (${interdit.join(', ')})` };
  return { ok: true, message: `CSP : stricte (script-src ${script.join(' ')})` };
}
