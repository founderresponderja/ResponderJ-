// RJ-16.4 «Visibilidade na IA» (maqueta aprovada a 30/11/2026, só Gemini).
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { Loader2 } from 'lucide-react';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import { localeOf, useLang, useT } from '../utils/i18n';

type Result = { question: string; appears: boolean; position: number | null; excerpt: string };
type Summary = { period: string; total: number; appears: number };
type State = {
  allowed: boolean; businessName: string; city: string; questions: string[]; suggestions: string[];
  latest: (Summary & { results: Result[]; createdAt: string }) | null; previous: Summary | null; nextRun: string;
  firstRunError?: string | null;
};

const AIVisibilityPanel: React.FC<{ establishmentId?: number | null; onGoToPlans?: () => void }> = ({ establishmentId = null, onGoToPlans }) => {
  const t = useT();
  const lang = useLang();
  const locale = localeOf(lang);
  const { getToken } = useAuth();
  const [data, setData] = useState<State | null>(null);
  const [city, setCity] = useState('');
  const [questions, setQuestions] = useState<string[]>(['', '', '']);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const apply = (s: State) => {
    setData(s);
    setCity(s.city);
    const q = s.questions.length ? s.questions : s.suggestions;
    setQuestions([0, 1, 2].map((i) => q[i] || ''));
    setEditing(!s.questions.length);
  };

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ lang, ...(establishmentId ? { establishmentId: String(establishmentId) } : {}) });
      const res = await fetch(`/api/ai-visibility?${q}`, { headers: await buildAuthHeaders({ getToken }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.message);
      apply(body);
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível carregar a Visibilidade na IA.', 'Could not load AI visibility.', 'No se pudo cargar la Visibilidad en IA.'));
    }
  }, [getToken, establishmentId, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/ai-visibility', {
        method: 'PUT', headers: await buildAuthHeaders({ getToken }),
        body: JSON.stringify({ establishmentId, city, questions: questions.filter((q) => q.trim()), lang }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.message);
      apply(body);
      if (body.firstRunError) notifyError(t('As perguntas ficaram guardadas, mas o teste falhou agora. Será feito na próxima noite.', 'Your questions were saved, but the test failed just now. It will run tonight.', 'Las preguntas se han guardado, pero la prueba ha fallado ahora. Se hará la próxima noche.'));
      else notifySuccess(t('Perguntas guardadas.', 'Questions saved.', 'Preguntas guardadas.'));
    } catch (err: any) {
      notifyError(err?.message || t('Não foi possível guardar.', 'Could not save.', 'No se pudo guardar.'));
    } finally { setSaving(false); }
  };

  const suggest = async () => {
    try {
      const q = new URLSearchParams({ lang, city, ...(establishmentId ? { establishmentId: String(establishmentId) } : {}) });
      const res = await fetch(`/api/ai-visibility?${q}`, { headers: await buildAuthHeaders({ getToken }) });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.suggestions?.length) throw new Error();
      setQuestions([0, 1, 2].map((i) => body.suggestions[i] || ''));
    } catch {
      notifyError(t('Não foi possível sugerir perguntas. Tente outra vez.', 'Could not suggest questions. Please try again.', 'No se pudieron sugerir preguntas. Inténtelo de nuevo.'));
    }
  };

  if (!data) return <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-brand-600" aria-label={t('A carregar', 'Loading', 'Cargando')} /></div>;

  if (!data.allowed) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
        <p className="font-semibold">{t('Saiba se a IA da Google recomenda o seu negócio', 'Find out if Google’s AI recommends your business', 'Sepa si la IA de Google recomienda su negocio')}</p>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('Disponível nos planos Essencial, Profissional e Agência: um teste por mês, com as perguntas que os seus clientes fazem.', 'Available on the Essencial, Professional and Agency plans: one test a month, with the questions your customers ask.', 'Disponible en los planes Essencial, Profesional y Agencia: una prueba al mes, con las preguntas que hacen sus clientes.')}</p>
        {onGoToPlans && <button type="button" onClick={onGoToPlans} className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold">{t('Ver planos', 'See plans', 'Ver planes')}</button>}
      </div>
    );
  }

  const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const fmtMonth = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
  const latest = data.latest;

  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">{t('Aparece nas respostas do Gemini', 'Appears in Gemini answers', 'Aparece en las respuestas de Gemini')}</p>
          <p className="text-3xl font-bold text-brand-700 dark:text-brand-400">{latest ? t(`${latest.appears} de ${latest.total}`, `${latest.appears} of ${latest.total}`, `${latest.appears} de ${latest.total}`) : '—'}</p>
          <p className="text-xs text-slate-500">
            {latest ? fmtMonth(latest.period) : t('Ainda sem teste', 'No test yet', 'Aún sin prueba')}
            {data.previous ? ` · ${t(`era ${data.previous.appears} de ${data.previous.total} em ${fmtMonth(data.previous.period)}`, `was ${data.previous.appears} of ${data.previous.total} in ${fmtMonth(data.previous.period)}`, `era ${data.previous.appears} de ${data.previous.total} en ${fmtMonth(data.previous.period)}`)}` : ''}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">{t('Próximo teste', 'Next test', 'Próxima prueba')}</p>
          <p className="text-2xl font-bold">{fmtDay(data.nextRun)}</p>
          <p className="text-xs text-slate-500">{t('automático, uma vez por mês', 'automatic, once a month', 'automática, una vez al mes')}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">{t('Perguntas', 'Questions', 'Preguntas')}</p>
            {!editing && <button type="button" onClick={() => setEditing(true)} className="text-xs text-brand-600 underline">{t('Editar', 'Edit', 'Editar')}</button>}
          </div>
          <p className="text-sm mt-1">{data.questions.length ? data.questions.map((q) => `«${q}»`).join(' · ') : t('Ainda não há perguntas.', 'No questions yet.', 'Aún no hay preguntas.')}</p>
        </div>
      </div>

      {editing && (
        <form onSubmit={save} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('Escreva até 3 perguntas como um cliente as faria à IA. Uma vez por mês perguntamos ao Gemini, com pesquisa Google, e vemos se o seu negócio aparece.', 'Write up to 3 questions as a customer would ask the AI. Once a month we ask Gemini, with Google Search, and check whether your business appears.', 'Escriba hasta 3 preguntas como las haría un cliente a la IA. Una vez al mes preguntamos a Gemini, con búsqueda de Google, y vemos si su negocio aparece.')}</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="block mb-1">{t('Cidade ou zona', 'City or area', 'Ciudad o zona')}</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-normal" placeholder={t('Ex.: Leiria', 'E.g.: Lisbon', 'Ej.: Oporto')} />
            </label>
            <button type="button" onClick={suggest} disabled={!city.trim()} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">{t('Sugerir perguntas', 'Suggest questions', 'Sugerir preguntas')}</button>
          </div>
          {questions.map((q, i) => (
            <label key={i} className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className="block mb-1">{t(`Pergunta ${i + 1}`, `Question ${i + 1}`, `Pregunta ${i + 1}`)}</span>
              <input value={q} maxLength={120} onChange={(e) => setQuestions((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-normal" />
            </label>
          ))}
          <div className="flex gap-2">
            <button type="submit" disabled={saving || !questions.some((q) => q.trim())} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold disabled:opacity-50">
              {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
              {latest ? t('Guardar perguntas', 'Save questions', 'Guardar preguntas') : t('Guardar e fazer o primeiro teste', 'Save and run the first test', 'Guardar y hacer la primera prueba')}
            </button>
            {data.questions.length > 0 && <button type="button" onClick={() => apply(data)} className="px-4 py-2 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-semibold">{t('Cancelar', 'Cancel', 'Cancelar')}</button>}
          </div>
          {saving && !latest && <p className="text-xs text-slate-500" role="status">{t('A perguntar ao Gemini… pode demorar até 30 segundos.', 'Asking Gemini… it can take up to 30 seconds.', 'Preguntando a Gemini… puede tardar hasta 30 segundos.')}</p>}
        </form>
      )}

      {latest && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('Resultado do último teste', 'Latest test result', 'Resultado de la última prueba')}</caption>
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th scope="col" className="py-2 pr-3 font-semibold">{t('Pergunta', 'Question', 'Pregunta')}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">Gemini (Google)</th>
                <th scope="col" className="py-2 font-semibold">{t('O que a IA disse', 'What the AI said', 'Lo que dijo la IA')}</th>
              </tr>
            </thead>
            <tbody>
              {latest.results.map((r) => (
                <tr key={r.question} className="border-b border-slate-100 dark:border-slate-800 align-top">
                  <td className="py-2.5 pr-3">{r.question}</td>
                  <td className={`py-2.5 pr-3 font-semibold whitespace-nowrap ${r.appears ? 'text-green-700' : 'text-red-700'}`}>
                    {r.appears ? `${t('Sim', 'Yes', 'Sí')}${r.position ? ` · ${r.position}.º` : ''}` : t('Não aparece', 'Not shown', 'No aparece')}
                  </td>
                  <td className="py-2.5 text-xs text-slate-500">
                    {r.appears ? (r.excerpt ? `«${r.excerpt}»` : '—')
                      : t('Dica: peça avaliações que falem disto (pedidos por QR code) e responda às avaliações com estas palavras.', 'Tip: ask for reviews that mention this (QR code requests) and use these words in your replies.', 'Consejo: pida reseñas que hablen de esto (peticiones por código QR) y use estas palabras en sus respuestas.')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11px] text-slate-500 mt-3">{t('As respostas da IA mudam de pessoa para pessoa e de dia para dia: veja a tendência de mês para mês.', 'AI answers vary between people and days: look at the trend month to month.', 'Las respuestas de la IA cambian entre personas y días: mire la tendencia de mes a mes.')}</p>
        </div>
      )}
    </div>
  );
};

export default AIVisibilityPanel;
