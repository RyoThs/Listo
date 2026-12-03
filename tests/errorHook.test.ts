import { describe, it, expect, vi } from 'vitest';
import { reportError, setErrorRecorder } from '../src/lib/errors';
import { deviceLabel } from '../src/lib/errorReport';

describe('Branchement du rapport d’erreurs', () => {
  it('reportError transmet l’erreur et l’endroit au journal', () => {
    const vu = vi.fn();
    setErrorRecorder(vu);
    const e = new Error('Boum');
    reportError(e, 'Mes listes');
    expect(vu).toHaveBeenCalledWith(e, 'Mes listes');
    setErrorRecorder(null);
  });

  it('si le journal plante, reportError ne plante jamais', () => {
    setErrorRecorder(() => { throw new Error('journal cassé'); });
    expect(() => reportError(new Error('Boum'), 'x')).not.toThrow();
    setErrorRecorder(null);
  });
});

describe('Type de téléphone (sans rien qui identifie la personne)', () => {
  it('dit seulement le système et sa version', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', false)).toBe('iPhone, iOS 18.1');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 15; Pixel 7)', true)).toBe('Android 15 · installée');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false)).toBe('Ordinateur Windows');
    expect(deviceLabel('', false)).toBe('Autre appareil');
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 15; Pixel 7)', false)).not.toMatch(/Pixel/);   // jamais le modèle exact
  });
});
