import React from 'react';
import { useT } from '../utils/i18n';

interface AssistantTipProps {
  status: 'idle' | 'loading' | 'success' | 'error';
}

// Dica da Sofia por cima do formulário de resposta, com a indicação «Assistente de IA».
const AssistantTip: React.FC<AssistantTipProps> = ({ status }) => {
  const t = useT();
  const avatarUrl = "https://images.unsplash.com/photo-1580489944761-15a19d654956?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80";

  let message = t(
    'Cole uma avaliação abaixo e eu proponho uma resposta. Reveja-a antes de a publicar.',
    'Paste a review below and I will suggest a reply. Review it before posting.',
    'Pegue una reseña abajo y le propongo una respuesta. Revísela antes de publicarla.',
  );
  let moodColor = "bg-brand-50 dark:bg-brand-900/20 border-brand-100 dark:border-brand-800 text-slate-700 dark:text-slate-300";

  switch (status) {
    case 'loading':
      message = t('A ler a avaliação e a escrever uma proposta…', 'Reading the review and writing a suggestion…', 'Leyendo la reseña y escribiendo una propuesta…');
      moodColor = "bg-indigo-50 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300";
      break;
    case 'success':
      message = t('Aqui está uma proposta. Pode editá-la, copiá-la ou pedir outra.', 'Here is a suggestion. You can edit it, copy it or ask for another one.', 'Aquí tiene una propuesta. Puede editarla, copiarla o pedir otra.');
      moodColor = "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300";
      break;
    case 'error':
      message = t('Não foi possível escrever a proposta. Tente outra vez.', 'Could not write the suggestion. Please try again.', 'No se pudo escribir la propuesta. Inténtelo de nuevo.');
      moodColor = "bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800 text-red-800 dark:text-red-300";
      break;
  }

  return (
    <div className="flex items-start gap-4 mb-6 animate-fade-in group">
      <div className="relative flex-shrink-0" aria-hidden>
        <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-br from-brand-300 to-indigo-300 shadow-md">
          <img src={avatarUrl} alt="" className="w-full h-full rounded-full object-cover border-2 border-white dark:border-slate-800" />
        </div>
        <div className={`absolute bottom-0 right-0 w-4 h-4 border-2 border-white dark:border-slate-900 rounded-full ${status === 'loading' ? 'bg-amber-400 animate-pulse' : 'bg-green-500'}`}></div>
      </div>

      <div className="flex-1 mt-1">
        <div className="flex items-center gap-2 mb-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">Sofia</h3>
            <span className="text-[10px] uppercase tracking-wider font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded">{t('Assistente de IA', 'AI assistant', 'Asistente de IA')}</span>
        </div>
        <div className={`relative p-3 rounded-2xl rounded-tl-none border shadow-sm ${moodColor} transition-colors duration-300`} role="status">
           <p className="text-sm leading-relaxed">{message}</p>
        </div>
      </div>
    </div>
  );
};

export default AssistantTip;
