// RJ-16.3: página pública /avaliar/<código>, aberta pelo QR code ou pela mensagem de WhatsApp.
// Mostra todas as plataformas por igual (sem perguntar antes se o cliente ficou satisfeito).
import React, { useEffect, useState } from 'react';
import { REVIEW_PLATFORMS, REVIEW_PLATFORM_LABEL } from '../shared/review-requests';
import { pick, langFromLocales, localeOf } from '../utils/i18n-core';

// Quem abre esta página é cliente do negócio (muitas vezes turista): segue a língua do navegador.
const lang = langFromLocales(typeof navigator !== 'undefined' ? navigator.languages : null);
const t = (pt: string, en: string, es: string) => pick(lang, pt, en, es);
// O leitor de ecrã lê com a voz da língua da página (index.html traz sempre «pt-PT»).
if (typeof document !== 'undefined') document.documentElement.lang = localeOf(lang);

interface PageData { name: string; logoUrl: string | null; links: Record<string, string> }

const PublicReviewPage: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<PageData | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    fetch(`/api/review-requests/public/${encodeURIComponent(token)}`)
      .then(async (res) => (res.ok ? setData(await res.json()) : setMissing(true)))
      .catch(() => setMissing(true));
  }, [token]);

  useEffect(() => {
    if (data?.name) document.title = t(`Avaliar ${data.name}`, `Review ${data.name}`, `Valorar ${data.name}`);
  }, [data?.name]);

  const available = data ? REVIEW_PLATFORMS.filter((p) => data.links?.[p]) : [];

  return (
    <main className="min-h-screen bg-[#F4F1EC] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-[#E8E3DA] p-8 text-center">
        {missing ? (
          <p className="text-slate-600">{t('Esta página não existe ou já não está disponível.', 'This page does not exist or is no longer available.', 'Esta página no existe o ya no está disponible.')}</p>
        ) : !data ? (
          <p className="text-slate-500">{t('A carregar…', 'Loading…', 'Cargando…')}</p>
        ) : (
          <>
            {data.logoUrl && <img src={data.logoUrl} alt="" className="w-20 h-20 mx-auto rounded-xl object-cover mb-4" />}
            <h1 className="text-2xl font-semibold text-[#0A3A3F]">{data.name}</h1>
            <p className="text-slate-600 mt-2 mb-6">{t('Obrigado pela visita. Onde prefere deixar a sua avaliação?', 'Thank you for your visit. Where would you like to leave your review?', 'Gracias por su visita. ¿Dónde prefiere dejar su reseña?')}</p>
            {available.length === 0 ? (
              <p className="text-slate-500 text-sm">{t('Ainda não há plataformas disponíveis.', 'No platforms available yet.', 'Aún no hay plataformas disponibles.')}</p>
            ) : (
              <div className="space-y-3">
                {available.map((p) => (
                  <a
                    key={p}
                    href={data.links[p]}
                    rel="noopener noreferrer"
                    className="block w-full rounded-xl bg-[#0F5F66] hover:bg-[#0A3A3F] text-white font-medium py-3"
                  >
                    {t(`Avaliar no ${REVIEW_PLATFORM_LABEL[p]}`, `Review on ${REVIEW_PLATFORM_LABEL[p]}`, `Valorar en ${REVIEW_PLATFORM_LABEL[p]}`)}
                  </a>
                ))}
              </div>
            )}
          </>
        )}
        <p className="text-xs text-slate-500 mt-8">Responder Já</p>
      </div>
    </main>
  );
};

export default PublicReviewPage;
