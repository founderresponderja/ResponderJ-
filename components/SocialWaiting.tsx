// Social · esperas (maqueta aprovada a 14/12/2026): segundos reais e barra que só mostra que está a trabalhar.
// Sem progresso inventado: o servidor não diz em que passo está.
import React, { useEffect, useState } from 'react';
import { useT } from '../utils/i18n';

/** A partir daqui mostra o aviso de que está a demorar mais do que o costume. */
export const SLOW_AFTER_S = 25;

/** Segundos desde que `active` passou a verdadeiro (0 quando inativo). */
export function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) { setSeconds(0); return; }
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return seconds;
}

/** Barra a andar (sem percentagem); parada para quem pediu menos movimento. */
export function WorkingBar() {
  return (
    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden" aria-hidden>
      <div className="h-full w-1/3 rounded-full bg-brand-600 animate-[social-working_1.4s_ease-in-out_infinite] motion-reduce:animate-none motion-reduce:ml-[33%]" />
      <style>{'@keyframes social-working{0%{margin-left:-33%}100%{margin-left:100%}}'}</style>
    </div>
  );
}

/** Mensagem de erro do Social com quantas tentativas o servidor fez e o botão «Tentar outra vez». */
export function SocialRetryError({ message, attempts, onRetry, disabled }: { message: string; attempts?: number; onRetry: () => void; disabled?: boolean }) {
  const t = useT();
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm" role="alert">
      <strong>{message}</strong>{' '}
      {attempts && attempts > 1 ? `${t(`A app já tentou ${attempts} vezes.`, `The app already tried ${attempts} times.`, `La app ya lo intentó ${attempts} veces.`)} ` : ''}
      {t('Não foi descontada nenhuma geração.', 'No generation was charged.', 'No se ha descontado ninguna generación.')}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={onRetry} disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-600 bg-white text-brand-700 text-xs font-semibold disabled:opacity-50">
          ↻ {t('Tentar outra vez', 'Try again', 'Intentar de nuevo')} · {t('1 geração', '1 generation', '1 generación')}
        </button>
      </div>
    </div>
  );
}
