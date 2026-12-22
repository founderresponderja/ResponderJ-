import React, { useState, useEffect, useRef } from 'react';
import { useT } from '../utils/i18n';
import { ReviewData } from '../types';
import { Copy, Check, MessageSquare, CircleAlert, Heart, SquarePen, Save, X, RefreshCw, Smile, Meh, Frown, ThumbsUp, Trash2, ShieldCheck } from 'lucide-react';
import { AiMark as Sparkles } from './Logo';
import { translations, Language } from '../utils/translations';
import { recuperarFoco } from '../utils/teclado';

interface ResponseCardProps {
  review: ReviewData;
  lang: Language;
  onToggleFavorite?: () => void;
  onAccept?: (responseText?: string) => Promise<void> | void;
  onDiscard?: () => Promise<void> | void;
  onRegenerate?: () => Promise<void> | void;
  isWorking?: boolean;
}

const ResponseCard: React.FC<ResponseCardProps> = ({
  review,
  lang,
  onToggleFavorite,
  onAccept,
  onDiscard,
  onRegenerate,
  isWorking = false,
}) => {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState(review.generatedResponse || '');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const t = translations[lang].app.card;

  const status = review.approvalStatus || 'pending';
  const isApproved = status === 'approved' || status === 'edited';
  const isDiscarded = status === 'discarded';
  const attempts = review.attemptsCount || 1;
  const canRegenerate = !isApproved && !isDiscarded && attempts < 3;

  useEffect(() => {
    setEditedText(review.generatedResponse || '');
  }, [review.generatedResponse]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [isEditing, editedText]);

  if (!review.generatedResponse) return null;

  const handleCopy = async () => {
    if (!isApproved || copied) return;
    try {
      await navigator.clipboard.writeText(review.generatedResponse || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  };

  const handleAcceptUnedited = async () => {
    if (!onAccept || isWorking) return;
    await onAccept();
  };

  const handleSaveEdit = async () => {
    if (!onAccept || isWorking) return;
    await onAccept(editedText.trim());
    setIsEditing(false);
    recuperarFoco('rj-resposta');
  };

  const handleCancelEdit = () => {
    setEditedText(review.generatedResponse || '');
    setIsEditing(false);
    recuperarFoco('rj-editar-btn');
  };

  const getSentimentBadge = (sentiment?: string) => {
    if (!sentiment) return null;
    // RJ-4.3: o servidor grava em minúsculas ("positive"); antes o selo mostrava sempre "Neutro".
    switch (sentiment.charAt(0).toUpperCase() + sentiment.slice(1).toLowerCase()) {
      case 'Positive':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300">
            <Smile size={14} /> {tr('Positivo', 'Positive', 'Positivo')}
          </span>
        );
      case 'Negative':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
            <Frown size={14} /> {tr('Negativo', 'Negative', 'Negativo')}
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Meh size={14} /> {tr('Neutro', 'Neutral', 'Neutro')}
          </span>
        );
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-brand-100 dark:border-slate-700 overflow-hidden animate-fade-in transition-colors relative group">
      <div className="bg-gradient-to-r from-brand-50 to-white dark:from-slate-800 dark:to-slate-900 p-4 border-b border-brand-100 dark:border-slate-700 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-brand-100 dark:bg-brand-500/20 rounded-lg text-brand-600 dark:text-brand-300">
            <MessageSquare size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">{tr('Sugestão da Sofia', 'Sofia’s suggestion', 'Sugerencia de Sofia')}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{review.tone}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {onToggleFavorite && !isEditing && isApproved && (
            <button
              onClick={onToggleFavorite}
              className={`p-2 rounded-lg transition-all duration-200 border ${
                review.isFavorite
                  ? 'bg-rose-50 dark:bg-rose-900/20 text-rose-500 border-rose-200 dark:border-rose-800'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-600 text-slate-500 hover:text-rose-500'
              }`}
              title={tr('Guardar nos favoritos', 'Save to favourites', 'Guardar en favoritos')}
            >
              <Heart size={16} fill={review.isFavorite ? 'currentColor' : 'none'} />
            </button>
          )}
          <button
            onClick={handleCopy}
            disabled={!isApproved || isEditing}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
              !isApproved
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                : copied
                ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
            title={!isApproved ? tr('Aceite a resposta primeiro para a poder copiar', 'Accept the reply first to copy it', 'Acepte la respuesta primero para poder copiarla') : tr('Copiar texto', 'Copy text', 'Copiar texto')}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? (t.copied || 'Copiado') : (t.copy || 'Copiar')}
          </button>
          <span role="status" className="sr-only">{copied ? tr('Texto copiado.', 'Text copied.', 'Texto copiado.') : ''}</span>
        </div>
      </div>

      <div className="p-6">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {getSentimentBadge(review.sentiment)}
          {review.keywords && review.keywords.length > 0 && review.keywords.map((keyword, i) => (
            <span key={i} className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800">
              <Sparkles size={10} className="text-brand-500" />
              {keyword}
            </span>
          ))}
          {!isApproved && !isDiscarded && (
            <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
              {tr(`Tentativa ${attempts} de 3`, `Attempt ${attempts} of 3`, `Intento ${attempts} de 3`)}
            </span>
          )}
        </div>

        {isEditing ? (
          <div className="animate-fade-in">
            <textarea
              ref={textareaRef}
              id="rj-editar-resposta"
              aria-label={tr('Texto da resposta', 'Reply text', 'Texto de la respuesta')}
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              className="w-full p-3 rounded-lg border-2 border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 outline-none focus:border-brand-500 focus:ring-0 transition-colors resize-none leading-relaxed"
              rows={5}
            />
            <div className="flex justify-end gap-2 mt-3">
              <button
                onClick={handleCancelEdit}
                disabled={isWorking}
                className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <X size={14} /> {tr('Cancelar', 'Cancel', 'Cancelar')}
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={isWorking || editedText.trim().length === 0}
                className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white rounded-lg transition-colors shadow-sm disabled:opacity-50"
              >
                <Save size={14} /> {tr('Aceitar editado', 'Accept edited', 'Aceptar editado')}
              </button>
            </div>
          </div>
        ) : (
          <div className="prose prose-slate dark:prose-invert max-w-none text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed min-h-[100px]">
            {review.generatedResponse}
          </div>
        )}

        {!isEditing && isApproved && (
          <div className="mt-4 p-3 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 flex items-center gap-3">
            <ShieldCheck size={20} className="text-green-600 dark:text-green-400 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-green-800 dark:text-green-200">
                {status === 'edited' ? tr('Resposta editada e aceite', 'Reply edited and accepted', 'Respuesta editada y aceptada') : tr('Resposta aceite', 'Reply accepted', 'Respuesta aceptada')}
              </p>
              <p className="text-xs text-green-700 dark:text-green-300">
                {tr('Foi descontado 1 crédito. Já pode copiar o texto.', '1 credit was used. You can now copy the text.', 'Se ha descontado 1 crédito. Ya puede copiar el texto.')}
              </p>
            </div>
          </div>
        )}

        {!isEditing && isDiscarded && (
          <div className="mt-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
            <Trash2 size={18} className="text-slate-500 flex-shrink-0" />
            <p className="text-sm text-slate-600 dark:text-slate-300">{tr('Resposta descartada. Sem custo.', 'Reply discarded. No charge.', 'Respuesta descartada. Sin coste.')}</p>
          </div>
        )}

        {!isEditing && !isApproved && !isDiscarded && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              onClick={handleAcceptUnedited}
              disabled={isWorking}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium shadow-sm disabled:opacity-50 transition-colors"
            >
              <ThumbsUp size={14} /> {tr('Aceitar', 'Accept', 'Aceptar')}
            </button>
            <button
              onClick={onRegenerate}
              disabled={isWorking || !canRegenerate}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
              title={!canRegenerate ? tr('Limite de 3 tentativas atingido', 'Limit of 3 attempts reached', 'Límite de 3 intentos alcanzado') : tr('Refazer', 'Redo', 'Rehacer')}
            >
              <RefreshCw size={14} className={isWorking ? 'animate-spin' : ''} /> {tr('Refazer', 'Redo', 'Rehacer')} ({attempts}/3)
            </button>
            <button
              id="rj-editar-btn"
              onClick={() => { setIsEditing(true); recuperarFoco('rj-editar-resposta'); }}
              disabled={isWorking}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <SquarePen size={14} /> {tr('Editar', 'Edit', 'Editar')}
            </button>
            <button
              onClick={onDiscard}
              disabled={isWorking}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 text-sm font-medium hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition-colors"
            >
              <Trash2 size={14} /> {tr('Descartar', 'Discard', 'Descartar')}
            </button>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-start gap-3">
          <CircleAlert size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong>{tr('Dica da Sofia:', 'Sofia’s tip:', 'Consejo de Sofia:')}</strong> {tr('Os créditos só descontam quando aceita a resposta. Refazer e editar são grátis.', 'Credits are only used when you accept the reply. Redoing and editing are free.', 'Los créditos solo se descuentan cuando acepta la respuesta. Rehacer y editar es gratis.')}
          </p>
        </div>
      </div>
    </div>
  );
};

export default ResponseCard;
