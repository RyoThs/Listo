import { describe, expect, it } from 'vitest';
import { shareErrorMessage, syncLabel } from '../src/lib/share/messages';
import { ShareGoneError } from '../src/lib/share/api';

describe('Messages du partage en direct', () => {
  it('erreurs claires pour Yoann et sa famille', () => {
    expect(shareErrorMessage(new ShareGoneError())).toBe('Cette liste partagée n’existe plus ou le lien n’est plus valable');
    expect(shareErrorMessage(new TypeError('Failed to fetch'))).toBe('Pas de réseau : réessaie quand tu es connecté');
    expect(shareErrorMessage(new DOMException('t', 'TimeoutError'))).toBe('Pas de réseau : réessaie quand tu es connecté');
    expect(shareErrorMessage(new Error('Le partage en direct n’est pas encore ouvert'))).toBe('Le partage en direct n’est pas encore ouvert');
    expect(shareErrorMessage('bizarre')).toBe("Oups, ça n'a pas marché. Réessaie.");
  });

  it('ligne d’état sous le titre de la liste', () => {
    const now = 1_000_000;
    expect(syncLabel('ok', now - 3000, now)).toBe('Partagée · à jour');
    expect(syncLabel('syncing', null, now)).toBe('Partagée · synchronisation…');
    expect(syncLabel('offline', now - 120_000, now)).toBe('Hors ligne · tes changements partiront au retour du réseau');
    expect(syncLabel('error', null, now)).toBe('Partagée · nouvel essai dans quelques secondes');
    expect(syncLabel('idle', null, now)).toBe('Partagée');
  });
});

describe('Nombre de personnes dans une liste partagée', () => {
  it('phrase simple selon le nombre', async () => {
    const { membersLabel } = await import('../src/lib/share/messages');
    expect(membersLabel(1)).toBe('Seulement toi pour l’instant : invite quelqu’un');
    expect(membersLabel(2)).toBe('2 personnes dans cette liste');
    expect(membersLabel(5)).toBe('5 personnes dans cette liste');
    expect(membersLabel(0)).toBe('Seulement toi pour l’instant : invite quelqu’un');
  });
});
