// Contrôle de sécurité automatique (règle de Yoann du 2026-11-29), lancé par GitHub après la construction :
//   npm run build && npm run securite
// S'arrête en erreur (= rien n'est fusionné ni publié) dès qu'un point n'est pas bon.
// Les points 4 (données extérieures + test d'attaque) et 5 (accès) restent vérifiés par les tests
// (tests/securite.test.ts, npm run test:regles) et par Claude à la lecture de la demande de fusion.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { trouverSecrets, trouverEndroitsDangereux, trouverInvisibles, verdictAudit, verdictCsp } from './securite-regles.mjs';

const resultats = [];
const noter = (ok, message, details = []) => resultats.push({ ok, message, details });
const fichiersSuivis = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const lisible = (f) => /\.(ts|tsx|js|mjs|cjs|json|html|css|md|yml|yaml|rules|sh|txt)$/.test(f) && f !== 'package-lock.json';

// 1. Secrets dans tous les fichiers suivis par Git
const secrets = [];
for (const f of fichiersSuivis.filter(lisible)) {
  if (!existsSync(f)) continue;
  for (const s of trouverSecrets(readFileSync(f, 'utf8'))) secrets.push(`${f}:${s.ligne} (${s.type})`);
}
noter(secrets.length === 0, `Secrets : ${secrets.length}`, secrets);

// 1 bis. Caractères invisibles dans tous les fichiers suivis (code caché, texte inversé, fausses variables)
const invisibles = [];
for (const f of fichiersSuivis.filter(lisible)) {
  if (!existsSync(f)) continue;
  for (const s of trouverInvisibles(readFileSync(f, 'utf8'))) invisibles.push(`${f}:${s.ligne} (${s.type})`);
}
noter(invisibles.length === 0, `Caractères invisibles : ${invisibles.length}`, invisibles);

// 2. Dépendances (npm audit sort en erreur quand il trouve une faille : on lit quand même son résultat)
let audit = null;
try {
  audit = JSON.parse(execFileSync('npm', ['audit', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
} catch (e) {
  try { audit = JSON.parse(e.stdout); } catch { audit = null; }
}
const a = verdictAudit(audit);
noter(a.ok, a.message);

// 3. Endroits dangereux dans le code de l'appli
const dangers = [];
for (const f of fichiersSuivis.filter((f) => /^src\/.*\.(ts|tsx)$/.test(f))) {
  for (const d of trouverEndroitsDangereux(readFileSync(f, 'utf8'))) dangers.push(`${f}:${d.ligne} (${d.type})`);
}
noter(dangers.length === 0, `Endroits dangereux : ${dangers.length}`, dangers);

// 6. CSP de la page construite
if (!existsSync('dist/index.html')) noter(false, 'CSP : page pas construite (lancer npm run build avant)');
else { const c = verdictCsp(readFileSync('dist/index.html', 'utf8')); noter(c.ok, c.message); }

// Rapport en français
console.log('Contrôle de sécurité automatique');
for (const r of resultats) {
  console.log(`${r.ok ? '✅' : '❌'} ${r.message}`);
  for (const d of r.details) console.log(`     ${d}`);
}
const rate = resultats.filter((r) => !r.ok).length;
console.log(rate ? `❌ ${rate} point(s) à corriger : rien ne doit être fusionné ni publié.` : '✅ Contrôle sécurité : OK');
process.exit(rate ? 1 : 0);
