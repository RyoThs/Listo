import { describe, it, expect } from 'vitest';
import { speechErrorMessage, readSpeechResult } from '../src/lib/speech';

// Saisie à la voix : les messages d'erreur en français et la lecture de ce que le téléphone a entendu.
const resultat = (morceaux: Array<[string, boolean]>, resultIndex = 0) => ({
  resultIndex,
  results: morceaux.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })),
});

describe('Saisie à la voix', () => {
  it('donne un message clair pour chaque panne du micro', () => {
    expect(speechErrorMessage('not-allowed')).toBe('Autorise le micro dans les réglages du navigateur.');
    expect(speechErrorMessage('service-not-allowed')).toBe('Autorise le micro dans les réglages du navigateur.');
    expect(speechErrorMessage('no-speech')).toBe("Je n'ai rien entendu, réessaie.");
    expect(speechErrorMessage('network')).toBe('La voix demande internet sur ce téléphone. Tape au clavier.');
    expect(speechErrorMessage('audio-capture')).toBe('La saisie vocale a échoué.');
    expect(speechErrorMessage(undefined)).toBe('La saisie vocale a échoué.');
  });

  it('phrase en cours : texte provisoire, rien d’ajouté', () => {
    expect(readSpeechResult(resultat([['deux litres', false]]))).toEqual({ text: 'deux litres', isFinal: false });
  });

  it('phrase terminée : texte complet sans espaces autour', () => {
    expect(readSpeechResult(resultat([[' 2 litres de lait ', true]]))).toEqual({ text: '2 litres de lait', isFinal: true });
  });

  it('assemble les morceaux à partir du premier nouveau résultat', () => {
    const e = resultat([['ancien', true], ['pommes', false], [' 2 kg', true]], 1);
    expect(readSpeechResult(e)).toEqual({ text: 'pommes 2 kg', isFinal: true });
  });

  it('résultat abîmé (téléphone bizarre) : texte vide, aucune erreur', () => {
    expect(readSpeechResult(null)).toEqual({ text: '', isFinal: false });
    expect(readSpeechResult({ resultIndex: 0, results: [[{ transcript: 42 }]] })).toEqual({ text: '', isFinal: false });
    expect(readSpeechResult({ resultIndex: 0, results: 'x' })).toEqual({ text: '', isFinal: false });
  });
});
