/**
 * Règle de sécurité CSP (audit du 2026-11-29) : la page n'exécute que le code de LISTO
 * et ne se connecte qu'aux services dont elle a besoin. Ajoutée seulement à la version
 * construite (npm run build) : le mode développement de Vite a besoin de code en ligne.
 * Nouveau service internet = l'ajouter ici (connect-src ou img-src), sinon il sera bloqué.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://www.themealdb.com",
  "font-src 'self'",
  "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://world.openfoodfacts.org https://www.themealdb.com",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Ajoute la balise CSP juste après <meta charset> dans la page HTML. */
export function ajouterCsp(html: string): string {
  const balise = `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`;
  return html.replace(/(<meta charset="[^"]*"\s*\/?>)/i, `$1\n    ${balise}`);
}
