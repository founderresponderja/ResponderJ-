// Social · Música sugerida (maqueta aprovada pelo Luís a 08/12/2026: Social-tendencias-musica-maqueta.png).
// Só estilos e palavras de pesquisa (sem nomes de canções), no Instagram, TikTok e Facebook.
import React from 'react';
import { useT } from '../utils/i18n';
import { Copy, Music } from 'lucide-react';
import { notifyError, notifySuccess } from '../utils/notify';

export interface MusicSuggestion { style: string; tempo: string; use: string; search: string }

const SocialMusicBox: React.FC<{ platform: string; label: string; items: MusicSuggestion[] }> = ({ platform, label, items }) => {
  const t = useT();
  if (!items.length) return null;
  const where = platform === 'tiktok'
    ? t('Escolha a música no próprio TikTok (vídeo → «Adicionar som»). Escreva o texto da pesquisa e ouça antes de escolher.', 'Pick the music in TikTok itself (video → «Add sound»). Type the search text and listen before choosing.', 'Elija la música en el propio TikTok (vídeo → «Añadir sonido»). Escriba el texto de búsqueda y escuche antes de elegir.')
    : t(`Escolha a música no próprio ${label} (Reel → «Áudio»). Escreva o texto da pesquisa e ouça antes de escolher.`, `Pick the music in ${label} itself (Reel → «Audio»). Type the search text and listen before choosing.`, `Elija la música en el propio ${label} (Reel → «Audio»). Escriba el texto de búsqueda y escuche antes de elegir.`);
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); notifySuccess(t('Pesquisa copiada.', 'Search copied.', 'Búsqueda copiada.')); }
    catch { notifyError(t('Não foi possível copiar.', 'Could not copy.', 'No se pudo copiar.')); }
  };
  return (
    <section aria-labelledby={`music-${platform}`} className="mt-3 rounded-xl border border-brand-100 bg-brand-50 dark:bg-slate-800 dark:border-slate-700 p-3">
      <h4 id={`music-${platform}`} className="text-sm font-semibold flex items-center gap-1.5">
        <Music size={14} aria-hidden /> {platform === 'tiktok' ? t('Música sugerida para o vídeo', 'Suggested music for the video', 'Música sugerida para el vídeo') : t('Música sugerida para um Reel', 'Suggested music for a Reel', 'Música sugerida para un Reel')}
      </h4>
      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{where}</p>
      <ul className="mt-2 space-y-1.5">
        {items.map((m, i) => (
          <li key={i} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold">{m.style}{m.tempo ? ` · ${m.tempo}` : ''}</p>
              <p className="text-[11px] text-slate-500">{m.use ? `${m.use} ` : ''}{t('Pesquise:', 'Search:', 'Busque:')} «{m.search}»</p>
            </div>
            <button type="button" onClick={() => copy(m.search)}
              className="flex-none inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold">
              <Copy size={12} aria-hidden /> {t('Copiar pesquisa', 'Copy search', 'Copiar búsqueda')}<span className="sr-only"> «{m.search}»</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 rounded-lg bg-amber-50 text-amber-800 px-2 py-1.5 text-[11px]">
        {t('Use só música da biblioteca da rede ou com direitos. As contas de empresa só podem usar a biblioteca comercial (sem êxitos das tabelas).', 'Only use music from the network\'s library or that you have rights to. Business accounts can only use the commercial library (no chart hits).', 'Use solo música de la biblioteca de la red o con derechos. Las cuentas de empresa solo pueden usar la biblioteca comercial (sin éxitos de las listas).')}
      </p>
    </section>
  );
};

export default SocialMusicBox;
