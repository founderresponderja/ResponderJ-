import React, { useState } from 'react';
import { useT } from '../utils/i18n';
import { ArrowLeft, Rocket, Code, Lightbulb, CircleCheckBig, Building2 } from 'lucide-react';
import { Theme } from '../App';

interface AboutPageProps {
  onBack: () => void;
  theme: Theme;
}

const AboutPage: React.FC<AboutPageProps> = ({ onBack, theme }) => {
  const t = useT();
  return (
    <div className={`min-h-screen ${theme === 'dark' ? 'bg-slate-950' : 'bg-gradient-to-br from-slate-50 to-emerald-50'} transition-colors duration-300`}>
      {/* Header */}
      <header className="border-b border-emerald-100 dark:border-emerald-900/30 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <button 
              onClick={onBack}
              className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('Voltar ao Início', 'Back to home', 'Volver al inicio')}
            </button>
            <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span className="font-bold text-slate-800 dark:text-white">Amplia Solutions</span>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 mb-6 bg-gradient-to-r from-emerald-400 to-green-500 rounded-2xl shadow-lg shadow-emerald-500/20">
            <Rocket className="w-8 h-8 text-white" />
          </div>
          <div className="mb-6 inline-block px-4 py-2 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-full text-sm font-semibold tracking-wide">
            Amplia Solutions
          </div>
          <h1 className="text-4xl md:text-6xl font-bold mb-6 bg-gradient-to-r from-emerald-600 to-green-600 dark:from-emerald-400 dark:to-green-400 bg-clip-text text-transparent leading-tight">
            Startup Portuguesa de <br/> {t('Soluções SaaS com IA', 'AI-powered SaaS solutions', 'Soluciones SaaS con IA')}
          </h1>
          <p className="text-xl text-slate-600 dark:text-slate-300 max-w-3xl mx-auto leading-relaxed">
            {t('Criamos soluções multiplataforma inteligentes, rápidas e acessíveis, desenvolvidas à medida das necessidades de cada cliente.', 'We build smart, fast and affordable cross-platform solutions, tailored to each client’s needs.', 'Creamos soluciones multiplataforma inteligentes, rápidas y accesibles, desarrolladas a medida de cada cliente.')}
          </p>
        </div>
      </section>

      {/* Vision Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-2 gap-12 items-center mb-20">
            <div>
              <h2 className="text-3xl font-bold mb-6 text-slate-900 dark:text-white">{t('A Nossa Visão', 'Our vision', 'Nuestra visión')}</h2>
              <p className="text-lg text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
                {t('A Amplia Solutions nasceu da convicção de que a tecnologia deve ser acessível e transformadora para empresas de todos os tamanhos. Especializamo-nos no desenvolvimento de soluções SaaS que integram inteligência artificial de forma prática e eficiente.', 'Amplia Solutions was born from the belief that technology should be accessible and transformative for businesses of every size. We specialise in SaaS solutions that bring artificial intelligence in a practical, efficient way.', 'Amplia Solutions nació de la convicción de que la tecnología debe ser accesible y transformadora para empresas de todos los tamaños. Nos especializamos en soluciones SaaS que integran la inteligencia artificial de forma práctica y eficiente.')}
              </p>
              <p className="text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('Como startup portuguesa, estamos comprometidos em oferecer soluções multiplataforma inovadoras que se adaptam às necessidades específicas de cada cliente, sempre com foco na rapidez de implementação e custo-benefício.', 'As a Portuguese startup, we are committed to innovative cross-platform solutions that adapt to each client’s specific needs, always focused on fast rollout and value for money.', 'Como startup portuguesa, nos comprometemos a ofrecer soluciones multiplataforma innovadoras que se adaptan a las necesidades de cada cliente, siempre centradas en la rapidez de implantación y la relación calidad-precio.')}
              </p>
            </div>
            <div className="flex justify-center">
              <div className="relative w-full max-w-md">
                <div className="absolute inset-0 bg-gradient-to-r from-emerald-400 to-green-500 rounded-2xl blur-2xl opacity-20 animate-pulse"></div>
                <div className="relative p-8 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-emerald-100 dark:border-emerald-900/50">
                  <Lightbulb className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-center text-slate-900 dark:text-white">{t('Soluções à Medida', 'Tailored solutions', 'Soluciones a medida')}</h3>
                  <div className="mt-6 space-y-3">
                    <div className="flex items-center gap-3">
                        <CircleCheckBig className="text-emerald-500 w-5 h-5" />
                        <span className="text-slate-600 dark:text-slate-300">{t('Software Inteligente', 'Smart software', 'Software inteligente')}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <CircleCheckBig className="text-emerald-500 w-5 h-5" />
                        <span className="text-slate-600 dark:text-slate-300">{t('Adaptação Rápida', 'Fast adaptation', 'Adaptación rápida')}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <CircleCheckBig className="text-emerald-500 w-5 h-5" />
                        <span className="text-slate-600 dark:text-slate-300">{t('Foco no Cliente', 'Customer focus', 'Enfoque en el cliente')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mb-20">
            <h2 className="text-3xl font-bold text-center mb-12 text-slate-900 dark:text-white">{t('O Que Nos Define', 'What defines us', 'Lo que nos define')}</h2>
            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  icon: <Rocket className="w-6 h-6 text-white" />,
                  title: t('Velocidade de Implementação', 'Speed of delivery', 'Velocidad de implantación'),
                  desc: t('Desenvolvemos e implementamos soluções rapidamente, permitindo que os nossos clientes vejam resultados em pouco tempo.', 'We build and roll out solutions quickly, so our clients see results fast.', 'Desarrollamos e implantamos soluciones rápidamente, para que nuestros clientes vean resultados en poco tiempo.')
                },
                {
                  icon: <Code className="w-6 h-6 text-white" />,
                  title: t('Multiplataforma', 'Cross-platform', 'Multiplataforma'),
                  desc: t('As nossas soluções funcionam em web, mobile e desktop, garantindo acessibilidade total aos utilizadores.', 'Our solutions work on web, mobile and desktop, so users can reach them anywhere.', 'Nuestras soluciones funcionan en web, móvil y escritorio, con plena accesibilidad para los usuarios.')
                },
                {
                  icon: <Lightbulb className="w-6 h-6 text-white" />,
                  title: t('IA Integrada', 'Built-in AI', 'IA integrada'),
                  desc: t('Incorporamos inteligência artificial de forma intuitiva, automatizando processos e melhorando a eficiência operacional.', 'We build in artificial intelligence intuitively, automating processes and improving efficiency.', 'Incorporamos la inteligencia artificial de forma intuitiva, automatizando procesos y mejorando la eficiencia.')
                }
              ].map((item, index) => (
                <div key={index} className="bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-sm border border-emerald-100 dark:border-emerald-900/50 hover:shadow-md transition-all text-center group">
                  <div className="w-12 h-12 bg-gradient-to-r from-emerald-400 to-green-500 rounded-xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                    {item.icon}
                  </div>
                  <h3 className="text-xl font-bold text-emerald-900 dark:text-emerald-400 mb-3">{item.title}</h3>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-r from-emerald-600 to-green-600 dark:from-emerald-800 dark:to-green-900 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-3xl font-bold mb-6">{t('Descubra o Que Podemos Criar Juntos', 'Discover what we can build together', 'Descubra lo que podemos crear juntos')}</h2>
          <p className="text-xl mb-8 text-emerald-50">
            {t('Experimente o Responder Já, a nossa primeira solução SaaS com IA, e descubra como podemos transformar a comunicação digital da sua empresa.', 'Try Responder Já, our first AI SaaS solution, and see how we can transform your company’s digital communication.', 'Pruebe Responder Já, nuestra primera solución SaaS con IA, y descubra cómo podemos transformar la comunicación digital de su empresa.')}
          </p>
          <button 
            onClick={onBack}
            className="bg-white text-emerald-800 hover:bg-emerald-50 px-8 py-4 rounded-xl text-lg font-bold shadow-lg hover:shadow-xl transition-all flex items-center gap-2 mx-auto"
          >
            <Rocket className="w-5 h-5" />
            {t('Começar Gratuitamente', 'Start for free', 'Empezar gratis')}
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="flex justify-center items-center gap-2 mb-6">
             <Building2 className="w-6 h-6 text-emerald-500" aria-hidden />
             <span className="text-xl font-bold">Amplia Solutions</span>
          </div>
          <p className="text-slate-400 mb-8">© {new Date().getFullYear()} Amplia Solutions. {t('Todos os direitos reservados.', 'All rights reserved.', 'Todos los derechos reservados.')}</p>
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm">
            <a href="/privacy" className="text-slate-400 hover:text-emerald-400 transition-colors">{t('Privacidade', 'Privacy', 'Privacidad')}</a>
            <a href="/terms" className="text-slate-400 hover:text-emerald-400 transition-colors">{t('Termos', 'Terms', 'Términos')}</a>
            <a href="mailto:geral@responderja.pt" className="text-slate-400 hover:text-emerald-400 transition-colors">{t('Contacto', 'Contact', 'Contacto')}</a>
            <a href="/acessibilidade" className="text-slate-400 hover:text-emerald-400 transition-colors">{t('Acessibilidade', 'Accessibility', 'Accesibilidad')}</a>
            <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-emerald-400 transition-colors">{t('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}</a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default AboutPage;