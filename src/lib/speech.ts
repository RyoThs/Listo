// Saisie à la voix : la partie « calcul », testable sans micro (le branchement au navigateur est dans features/voice/useSpeech.ts).

/** Le message affiché quand le micro ou la reconnaissance vocale échoue. */
export function speechErrorMessage(code: unknown): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'Autorise le micro dans les réglages du navigateur.';
  if (code === 'no-speech') return "Je n'ai rien entendu, réessaie.";
  if (code === 'network') return 'La voix demande internet sur ce téléphone. Tape au clavier.';
  return 'La saisie vocale a échoué.';
}

/**
 * Lit ce que le téléphone a entendu. `isFinal` = la phrase est terminée (on l'ajoute à la liste) ;
 * sinon c'est un texte provisoire affiché pendant qu'on parle. Un résultat abîmé donne un texte vide.
 */
export function readSpeechResult(event: unknown): { text: string; isFinal: boolean } {
  const e = event as { resultIndex?: unknown; results?: unknown } | null;
  // Dans le navigateur, `results` est une « liste » qui n'est pas un vrai tableau : on vérifie seulement sa longueur.
  const results = e?.results as ArrayLike<{ 0?: { transcript?: unknown }; isFinal?: unknown }> | undefined;
  if (!results || typeof results !== 'object' || typeof results.length !== 'number') return { text: '', isFinal: false };
  const start = typeof e?.resultIndex === 'number' && e.resultIndex >= 0 ? e.resultIndex : 0;
  let text = '';
  let isFinal = false;
  for (let i = start; i < results.length; i++) {
    const transcript = results[i]?.[0]?.transcript;
    if (typeof transcript !== 'string') continue;
    text += transcript;
    if (results[i].isFinal === true) isFinal = true;
  }
  text = text.trim();
  return { text, isFinal: isFinal && text !== '' };
}
