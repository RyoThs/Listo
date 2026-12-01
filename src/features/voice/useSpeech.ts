import { useCallback, useEffect, useRef, useState } from 'react';
import { readSpeechResult, speechErrorMessage } from '../../lib/speech';

// Saisie à la voix avec la reconnaissance vocale du navigateur.
// Très bien supportée par Chrome sur Android ; sur iPhone, Safari la propose selon la version d'iOS.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Recognition = any;
const getCtor = (): (new () => Recognition) | undefined =>
  typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export function useSpeech(onFinal: (text: string) => void) {
  const supported = !!getCtor();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError(null);
    const rec = new Ctor();
    rec.lang = 'fr-FR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      const { text, isFinal } = readSpeechResult(e);
      if (isFinal) { setInterim(''); finalRef.current(text); }
      else setInterim(text);
    };
    rec.onerror = (e: any) => setError(speechErrorMessage(e?.error));
    rec.onend = () => { setListening(false); setInterim(''); };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('Le micro n’a pas pu démarrer. Réessaie.');
    }
  }, []);

  useEffect(() => () => recRef.current?.abort?.(), []);
  return { supported, listening, interim, error, start, stop };
}
