// Lien d'invitation du partage en direct : https://…/Listo/#rejoindre=<identifiant>.<code>
// Le tout est après le « # » : il n'est jamais envoyé à GitHub, il reste dans le téléphone.
// Le code (32 caractères au hasard) est la « clé » de la liste : les règles Firestore refusent d'entrer sans lui.

export const INVITE_KEY = 'rejoindre';
const PATTERN = new RegExp(`#${INVITE_KEY}=([A-Za-z0-9]{20})\\.([0-9a-f]{32})(?![0-9a-zA-Z])`);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** 32 caractères hexadécimaux tirés au hasard par le téléphone (128 bits : impossible à deviner). */
export function newShareCode(): string {
  return Array.from(randomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Identifiant de la liste partagée (20 lettres et chiffres, comme Firestore). */
export function newShareId(): string {
  return Array.from(randomBytes(20), (b) => LETTERS[b % LETTERS.length]).join('');
}

export function buildInviteLink(appUrl: string, pid: string, code: string): string {
  return `${appUrl.replace(/#.*$/, '')}#${INVITE_KEY}=${pid}.${code}`;
}

/** Cherche une invitation dans un texte. Rien de valide = null (on ne fait jamais confiance au lien). */
export function readInviteLink(text: string): { pid: string; code: string } | null {
  const m = PATTERN.exec(text);
  return m ? { pid: m[1], code: m[2] } : null;
}
