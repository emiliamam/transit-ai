// Голосовой ввод и озвучка через Web Speech API браузера (модальность «аудио»).
// Распознавание есть в Chrome/Edge/Safari; в Firefox кнопка микрофона скрывается.
import { useCallback, useEffect, useRef, useState } from 'react';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any =
  typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : undefined;

export function useSpeechRecognition(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<any>(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    if (!SR) return;
    setError(null);
    const rec = new SR();
    rec.lang = 'ru-RU';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e: any) => {
      let tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) cb.current(r[0].transcript.trim());
        else tmp += r[0].transcript;
      }
      setInterim(tmp);
    };
    rec.onerror = (e: any) =>
      setError(e.error === 'not-allowed' ? 'Нет доступа к микрофону' : `Ошибка распознавания: ${e.error}`);
    rec.onend = () => {
      setListening(false);
      setInterim('');
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { supported: !!SR, listening, interim, error, start, stop };
}

/** Убрать Markdown, чтобы синтезатор не читал звёздочки и решётки. */
function plain(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[#>*_`|-]+/g, ' ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useSpeechSynthesis() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const speak = useCallback(
    (id: string, text: string) => {
      if (!supported) return;
      speechSynthesis.cancel();
      if (speakingId === id) {
        setSpeakingId(null);
        return;
      }
      const u = new SpeechSynthesisUtterance(plain(text));
      u.lang = 'ru-RU';
      const ru = speechSynthesis.getVoices().find((v) => v.lang.startsWith('ru'));
      if (ru) u.voice = ru;
      u.onend = () => setSpeakingId(null);
      u.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      speechSynthesis.speak(u);
    },
    [supported, speakingId],
  );

  useEffect(() => () => {
    if (supported) speechSynthesis.cancel();
  }, [supported]);

  return { supported, speakingId, speak };
}
