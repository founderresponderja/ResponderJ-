import React from 'react';
import { Sparkles, ReceiptText, Target } from 'lucide-react';
import { useT } from '../utils/i18n';
import { PublicHeader, PublicFooter, type PublicTarget } from './PublicChrome';

interface AboutPageProps {
  onNavigate: (v: PublicTarget) => void;
}

// «Sobre nós»: quem faz o Responder Já. Textos alinhados com ampliasolutions.pt (dezembro de 2026).
const AboutPage: React.FC<AboutPageProps> = ({ onNavigate }) => {
  const t = useT();
  const points = [
    { icon: Sparkles, title: t('IA integrada', 'Built-in AI', 'IA integrada'), text: t('Usamos inteligência artificial para desenvolver mais depressa e para pôr IA útil dentro das apps que entregamos.', 'We use AI to build faster and to put useful AI inside the apps we deliver.', 'Usamos inteligencia artificial para desarrollar más rápido y para poner IA útil dentro de las apps que entregamos.') },
    { icon: ReceiptText, title: t('Preço fechado', 'Fixed price', 'Precio cerrado'), text: t('Âmbito escrito, preço fechado e prazos claros. Sem faturas inesperadas.', 'Written scope, fixed price and clear deadlines. No surprise invoices.', 'Alcance por escrito, precio cerrado y plazos claros. Sin facturas inesperadas.') },
    { icon: Target, title: t('Foco no negócio', 'Business first', 'Foco en el negocio'), text: t('Começamos pelo problema do seu negócio, não pela tecnologia.', 'We start from your business problem, not from the technology.', 'Empezamos por el problema de su negocio, no por la tecnología.') },
  ];
  const products = [
    { name: 'Responder Já', text: t('gestão de avaliações online', 'online review management', 'gestión de reseñas online') },
    { name: 'Lia', text: t('agente de carreira', 'career agent', 'agente de carrera') },
    { name: 'Home Studio', text: t('decoração com IA', 'AI home decoration', 'decoración con IA') },
    { name: 'Avrio', text: t('acessibilidade de sites', 'website accessibility', 'accesibilidad de sitios web') },
    { name: 'Subly', text: t('subscrições e newsletters (em breve)', 'subscriptions and newsletters (coming soon)', 'suscripciones y newsletters (próximamente)') },
    { name: 'Relvo', text: t('relatório de sustentabilidade (em breve)', 'sustainability report (coming soon)', 'informe de sostenibilidad (próximamente)') },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
      <PublicHeader onNavigate={onNavigate} backLabel={t('Voltar ao início', 'Back to home', 'Volver al inicio')} />

      <section className="py-20 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <img src="/brand/amplia-symbol.png" alt="" width={72} height={72} className="mx-auto mb-6 w-[72px] h-[72px] rounded-2xl" />
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600 mb-3">{t('Sobre nós', 'About us', 'Sobre nosotros')}</p>
          <h1 className="text-4xl md:text-5xl font-bold mb-6">{t('O Responder Já é feito pela Amplia Solutions', 'Responder Já is made by Amplia Solutions', 'Responder Já está hecho por Amplia Solutions')}</h1>
          <p className="text-lg text-slate-600 dark:text-slate-300">{t('Um estúdio português que cria aplicações web e móveis para pequenas empresas, com inteligência artificial integrada.', 'A Portuguese studio that builds web and mobile apps for small businesses, with built-in AI.', 'Un estudio portugués que crea aplicaciones web y móviles para pequeñas empresas, con inteligencia artificial integrada.')}</p>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 space-y-5 text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{t('Quem somos', 'Who we are', 'Quiénes somos')}</h2>
          <p>{t('A Amplia é um estúdio de desenvolvimento fundado por Luís Pedrosa. Trabalhamos com desenvolvimento assistido por inteligência artificial e reaproveitamos componentes já testados nos nossos próprios produtos, o que nos permite entregar mais depressa e a preço fechado.', 'Amplia is a development studio founded by Luís Pedrosa. We work with AI-assisted development and reuse components already tested in our own products, which lets us deliver faster and at a fixed price.', 'Amplia es un estudio de desarrollo fundado por Luís Pedrosa. Trabajamos con desarrollo asistido por inteligencia artificial y reutilizamos componentes ya probados en nuestros propios productos, lo que nos permite entregar más rápido y a precio cerrado.')}</p>
          <p>{t('Acreditamos que a tecnologia deve trabalhar para as pessoas, não o contrário. Dizemos o que custa e quanto demora, e cumprimos.', 'We believe technology should work for people, not the other way round. We say what it costs and how long it takes, and we deliver.', 'Creemos que la tecnología debe trabajar para las personas, no al revés. Decimos lo que cuesta y cuánto tarda, y cumplimos.')}</p>
        </div>
      </section>

      <section className="py-20 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">{t('O que nos torna diferentes', 'What makes us different', 'Qué nos hace diferentes')}</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {points.map(({ icon: Icon, title, text }) => (
              <div key={title} className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                <div className="w-16 h-16 mx-auto bg-brand-100 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6">
                  <Icon className="w-8 h-8" aria-hidden />
                </div>
                <h3 className="text-xl font-bold mb-2">{title}</h3>
                <p className="text-slate-600 dark:text-slate-300">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold mb-8 text-center">{t('Produtos da Amplia', 'Amplia products', 'Productos de Amplia')}</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {products.map((p) => (
              <li key={p.name} className="py-4 flex flex-wrap justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                <span className="text-slate-600 dark:text-slate-300">{p.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-slate-600 dark:text-slate-300">
            {t('Também fazemos apps à medida para empresas:', 'We also build custom apps for businesses:', 'También hacemos apps a medida para empresas:')}{' '}
            <a href="https://www.ampliasolutions.pt" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">ampliasolutions.pt</a>
          </p>
        </div>
      </section>

      <section className="py-20 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-900 text-white">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">{t('Experimente o Responder Já', 'Try Responder Já', 'Pruebe Responder Já')}</h2>
          <p className="text-lg text-brand-100 mb-8">{t('7 dias grátis, sem cartão.', '7 days free, no card.', '7 días gratis, sin tarjeta.')}</p>
          <button type="button" onClick={() => onNavigate('register')} className="rounded-full bg-white text-brand-700 px-8 py-4 font-bold hover:shadow-lg">
            {t('Testar Grátis', 'Try for free', 'Probar gratis')}
          </button>
        </div>
      </section>

      <PublicFooter onNavigate={onNavigate} />
    </div>
  );
};

export default AboutPage;
