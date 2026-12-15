
import React from 'react';
import { useT } from '../utils/i18n';
import { BarChart3, Clock, CheckCircle2, ArrowRight, ShieldCheck, Sun, Moon, Info, Zap, Share2, MessageSquare, Globe, Smartphone, TrendingUp, Award, Bot, Megaphone, BookOpenCheck, Mail, CalendarClock } from 'lucide-react';
import { AiMark as Sparkles } from './Logo';
import { translations, Language } from '../utils/translations';
import { Theme } from '../App';
import PricingSection from './PricingSection';
import { latestArticle } from './BlogPage';
import { goToLegalId } from './PublicChrome';
import { Logo, RJSymbol } from './Logo';

interface LandingPageProps {
  onNavigateToLogin: () => void;
  onNavigateToAbout?: () => void;
  onNavigateToCookies?: () => void;
  onNavigateToPrivacy?: () => void;
  onNavigateToTerms?: () => void;
  lang: Language;
  setLang: (l: Language) => void;
  theme: Theme;
  toggleTheme: () => void;
}

const LandingPage: React.FC<LandingPageProps> = ({ 
  onNavigateToLogin, 
  onNavigateToAbout, 
  onNavigateToCookies, 
  onNavigateToPrivacy,
  onNavigateToTerms,
  lang, 
  setLang, 
  theme, 
  toggleTheme 
}) => {
  const t = translations[lang].landing;
  const tr = useT();
  const tn = translations[lang].nav;
  const copy = {
    pt: {
      badgePrefix: "Novo:",
      badgeText: "Transforme as melhores avaliações em posts para as redes",
      learnMore: "Saber Mais",
      stats: ["versões de resposta por avaliação; só paga a que aprovar", "Línguas", "Ligação direta", "Teste grátis, sem cartão"],
      howTitle: "Como funciona",
      howDesc: "Do Google à resposta publicada em 4 passos. Nada é publicado sem a sua aprovação.",
      featuresTitle: "O que o Responder Já faz",
      featuresDesc: "Responder às avaliações e às reclamações, acompanhar o que os clientes dizem e transformar os elogios em posts.",
      benefitsTitle: "Porque vale a pena responder",
      benefitsDesc: "Responder a todas as avaliações mostra a quem pesquisa que o negócio está atento.",
      ctaTitle: "Experimente com as suas avaliações",
      ctaDesc: "Ligue o Google, gere a primeira resposta e veja se lhe poupa tempo. Sem cartão de crédito.",
      ctaPrimary: "Começar Teste Gratuito",
      ctaSecondary: "Ver Planos e Preços",
      freeTrial: "7 dias grátis",
      noCard: "Sem cartão de crédito",
      support: "Equipa responde em 1 dia útil",
      aboutUs: "Sobre Nós",
      privacy: "Privacidade",
      terms: "Termos",
      cookies: "Cookies",
    },
    en: {
      badgePrefix: "New:",
      badgeText: "Turn your best reviews into social posts",
      learnMore: "Learn More",
      stats: ["reply versions per review; you only pay for the one you approve", "Languages", "Direct connection", "Free trial, no card"],
      howTitle: "How it works",
      howDesc: "From Google to a published reply in 4 steps. Nothing is posted without your approval.",
      featuresTitle: "What Responder Já does",
      featuresDesc: "Reply to reviews and complaints, follow what customers say and turn praise into posts.",
      benefitsTitle: "Why replying matters",
      benefitsDesc: "Replying to every review shows people searching that the business cares.",
      ctaTitle: "Try it with your own reviews",
      ctaDesc: "Connect Google, generate your first reply and see if it saves you time. No credit card.",
      ctaPrimary: "Start Free Trial",
      ctaSecondary: "View Plans & Pricing",
      freeTrial: "7 days free",
      noCard: "No credit card",
      support: "Our team replies within 1 working day",
      aboutUs: "About Us",
      privacy: "Privacy",
      terms: "Terms",
      cookies: "Cookies",
    },
    es: {
      badgePrefix: "Nuevo:",
      badgeText: "Convierta sus mejores reseñas en posts para redes",
      learnMore: "Saber Más",
      stats: ["versiones de respuesta por reseña; solo paga la que aprueba", "Idiomas", "Conexión directa", "Prueba gratis, sin tarjeta"],
      howTitle: "Cómo funciona",
      howDesc: "De Google a la respuesta publicada en 4 pasos. Nada se publica sin su aprobación.",
      featuresTitle: "Lo que hace Responder Já",
      featuresDesc: "Responder a las reseñas y reclamaciones, seguir lo que dicen los clientes y convertir los elogios en posts.",
      benefitsTitle: "Por qué vale la pena responder",
      benefitsDesc: "Responder a todas las reseñas muestra a quien busca que el negocio está atento.",
      ctaTitle: "Pruébelo con sus propias reseñas",
      ctaDesc: "Conecte Google, genere la primera respuesta y vea si le ahorra tiempo. Sin tarjeta de crédito.",
      ctaPrimary: "Empezar Prueba Gratis",
      ctaSecondary: "Ver Planes y Precios",
      freeTrial: "7 días gratis",
      noCard: "Sin tarjeta de crédito",
      support: "El equipo responde en 1 día laborable",
      aboutUs: "Sobre Nosotros",
      privacy: "Privacidad",
      terms: "Términos",
      cookies: "Cookies",
    },
  }[lang];


  const featuresByLang = {
    pt: [
      {
        title: "Respostas escritas pela IA da Google",
        description: "O Gemini escreve a resposta no tom do seu negócio e na língua do cliente. Revê, edita e aprova antes de publicar.",
        details: ["Sentimento de cada avaliação", "Deteção automática da língua", "Adapta-se ao tom do seu negócio", "Os seus dados não treinam modelos de IA"],
        badge: "Google Gemini",
      },
      {
        title: "Google e as outras plataformas",
        description: "Ligação direta ao Perfil da Empresa no Google: as avaliações entram sozinhas. Para Booking, TripAdvisor, Facebook e outras, cole a avaliação e copie a resposta gerada.",
        details: ["Perfil da Empresa no Google: sincronização automática", "TripAdvisor e Booking: a resposta é copiada e a página abre com um clique", "Todas as avaliações num só lugar", "Facebook: ligação direta em breve"],
        badge: "Google ligado",
      },
      {
        title: "Elogios que viram posts",
        description: "As avaliações de 4 e 5 estrelas passam a posts com um toque. Escreva uma ideia e a IA prepara o texto para LinkedIn, X, Instagram, Facebook e TikTok, e cria a imagem.",
        details: ["Cartão da avaliação com o logótipo do negócio", "Textos para as 5 redes num só pedido", "Imagens criadas pela IA", "Gerações mensais incluídas no plano"],
        badge: "Redes sociais",
      },
      {
        title: "Livro de Reclamações sem prazos falhados",
        description: "As reclamações do Livro de Reclamações Eletrónico e do Portal da Queixa chegam a um só sítio, com o prazo de resposta à vista. A IA prepara o rascunho; a resposta é sua.",
        details: ["Basta reencaminhar os emails dos avisos", "Prazo legal de 15 dias úteis contado por si", "Rascunho da resposta com IA", "Estado de cada reclamação: nova, em resposta, respondida"],
        badge: "Livro de Reclamações",
      },
      {
        title: "Estatísticas",
        description: "Painel com as métricas das suas avaliações e respostas para acompanhar a reputação.",
        details: ["Métricas de avaliações e respostas", "Nota média por plataforma", "Se o Gemini recomenda o seu negócio (teste mensal)", "Histórico de respostas"],
        badge: "Painel",
      },
      {
        title: "Segurança e privacidade",
        description: "Dados protegidos e tratados de acordo com o RGPD.",
        details: ["Tokens de acesso encriptados (AES-256)", "Pensado para o RGPD", "Backups automáticos da base de dados", "Registo das ações de administração"],
        badge: "RGPD",
      },
    ],
    en: [
      {
        title: "Replies written by Google's AI",
        description: "Gemini writes the reply in your business's tone and in the customer's language. You review, edit and approve before posting.",
        details: ["Sentiment of each review", "Automatic language detection", "Adapts to your business's tone", "Your data never trains AI models"],
        badge: "Google Gemini",
      },
      {
        title: "Google and other platforms",
        description: "Direct connection to Google Business Profile: reviews come in on their own. For Booking, TripAdvisor, Facebook and others, paste the review and copy the generated reply.",
        details: ["Google Business Profile: automatic sync", "TripAdvisor and Booking: the reply is copied and the page opens in one click", "All reviews in one place", "Facebook: direct connection coming soon"],
        badge: "Google connected",
      },
      {
        title: "Praise that becomes posts",
        description: "4 and 5-star reviews become posts in one tap. Write an idea and the AI drafts the text for LinkedIn, X, Instagram, Facebook and TikTok, and creates the image.",
        details: ["Review card with your business logo", "Text for all 5 networks in one go", "AI-generated images", "Monthly generations included in your plan"],
        badge: "Social media",
      },
      {
        title: "Complaints Book without missed deadlines",
        description: "Complaints from Portugal's electronic Complaints Book (Livro de Reclamações) and Portal da Queixa arrive in one place, with the reply deadline in sight. The AI drafts the reply; the answer is yours.",
        details: ["Just forward the notification emails", "15-working-day legal deadline counted for you", "AI-drafted reply", "Status of each complaint: new, replying, answered"],
        badge: "Complaints Book",
      },
      {
        title: "Statistics",
        description: "Dashboard with your review and reply metrics to track your reputation.",
        details: ["Review and reply metrics", "Average rating by platform", "Whether Gemini recommends your business (monthly test)", "Reply history"],
        badge: "Dashboard",
      },
      {
        title: "Security and privacy",
        description: "Data protected and handled in line with the GDPR.",
        details: ["Encrypted access tokens (AES-256)", "Built for the GDPR", "Automatic database backups", "Log of admin actions"],
        badge: "GDPR",
      },
    ],
    es: [
      {
        title: "Respuestas escritas por la IA de Google",
        description: "Gemini escribe la respuesta en el tono de su negocio y en el idioma del cliente. Usted revisa, edita y aprueba antes de publicar.",
        details: ["Sentimiento de cada reseña", "Detección automática del idioma", "Se adapta al tono de su negocio", "Sus datos no entrenan modelos de IA"],
        badge: "Google Gemini",
      },
      {
        title: "Google y otras plataformas",
        description: "Conexión directa con Google Business Profile: las reseñas llegan solas. Para Booking, TripAdvisor, Facebook y otras, pega la reseña y copia la respuesta generada.",
        details: ["Google Business Profile: sincronización automática", "TripAdvisor y Booking: la respuesta se copia y la página se abre con un clic", "Todas las reseñas en un solo lugar", "Facebook: conexión directa próximamente"],
        badge: "Google conectado",
      },
      {
        title: "Elogios que se convierten en posts",
        description: "Las reseñas de 4 y 5 estrellas se convierten en posts con un toque. Escriba una idea y la IA prepara el texto para LinkedIn, X, Instagram, Facebook y TikTok, y crea la imagen.",
        details: ["Tarjeta de la reseña con el logotipo del negocio", "Textos para las 5 redes en una sola petición", "Imágenes creadas por la IA", "Generaciones mensuales incluidas en el plan"],
        badge: "Redes sociales",
      },
      {
        title: "Libro de Reclamaciones sin plazos incumplidos",
        description: "Las reclamaciones del Libro de Reclamaciones Electrónico portugués y del Portal da Queixa llegan a un solo sitio, con el plazo de respuesta a la vista. La IA prepara el borrador; la respuesta es suya.",
        details: ["Basta reenviar los emails de aviso", "Plazo legal de 15 días hábiles contado por usted", "Borrador de la respuesta con IA", "Estado de cada reclamación: nueva, en respuesta, respondida"],
        badge: "Libro de Reclamaciones",
      },
      {
        title: "Estadísticas",
        description: "Panel con las métricas de sus reseñas y respuestas para seguir su reputación.",
        details: ["Métricas de reseñas y respuestas", "Nota media por plataforma", "Si Gemini recomienda su negocio (prueba mensual)", "Historial de respuestas"],
        badge: "Panel",
      },
      {
        title: "Seguridad y privacidad",
        description: "Datos protegidos y tratados de acuerdo con el RGPD.",
        details: ["Tokens de acceso cifrados (AES-256)", "Pensado para el RGPD", "Copias de seguridad automáticas de la base de datos", "Registro de acciones de administración"],
        badge: "RGPD",
      },
    ],
  };

  const stepsByLang = {
    pt: [
      { step: "1", title: "Ligar o Google", desc: "Ligue o Perfil da Empresa no Google em poucos minutos. As avaliações de outras plataformas podem ser coladas." },
      { step: "2", title: "Escolher o tom", desc: "Diga como o seu negócio fala: mais formal, mais próximo, o que nunca dizer." },
      { step: "3", title: "Rever e aprovar", desc: "A IA prepara a resposta. Só é publicada quando a aprovar, e só a aprovada gasta crédito." },
      { step: "4", title: "Acompanhar", desc: "Veja no painel as avaliações, as respostas e a evolução da nota." },
    ],
    en: [
      { step: "1", title: "Connect Google", desc: "Connect your Google Business Profile in a few minutes. Reviews from other platforms can be pasted in." },
      { step: "2", title: "Choose the tone", desc: "Tell us how your business speaks: more formal, friendlier, what never to say." },
      { step: "3", title: "Review and approve", desc: "The AI drafts the reply. It is only posted when you approve it, and only approved replies use credits." },
      { step: "4", title: "Follow up", desc: "See reviews, replies and how your rating evolves on the dashboard." },
    ],
    es: [
      { step: "1", title: "Conectar Google", desc: "Conecte su Perfil de Empresa en Google en pocos minutos. Las reseñas de otras plataformas se pueden pegar." },
      { step: "2", title: "Elegir el tono", desc: "Diga cómo habla su negocio: más formal, más cercano, lo que nunca decir." },
      { step: "3", title: "Revisar y aprobar", desc: "La IA prepara la respuesta. Solo se publica cuando la aprueba, y solo la aprobada gasta crédito." },
      { step: "4", title: "Seguir", desc: "Vea en el panel las reseñas, las respuestas y la evolución de la nota." },
    ],
  };

  // RJ-5.3: CRM e Calendário de Conteúdo retirados (não existem no produto; ficam como ideias futuras).
  const featureIcons = [Bot, Share2, Megaphone, BookOpenCheck, BarChart3, ShieldCheck];
  const stepIcons = [Share2, SettingsIcon, Zap, TrendingUp];

  const features = featuresByLang[lang].map((feature, index) => ({
    ...feature,
    icon: featureIcons[index],
  }));

  const steps = stepsByLang[lang].map((item, index) => ({
    ...item,
    icon: stepIcons[index],
  }));

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 font-sans text-slate-900 dark:text-white transition-colors duration-300 overflow-x-hidden animate-fade-in">
      {/* Navbar */}
      <nav className="fixed w-full z-50 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap justify-between items-center">
          <button type="button" aria-label={tr('Responder Já — voltar ao início da página', 'Responder Já — back to the top of the page', 'Responder Já — volver al inicio de la página')} className="flex items-center gap-2 group cursor-pointer" onClick={() => window.scrollTo(0,0)}>
            <Logo className="w-8 h-8 group-hover:rotate-12 transition-transform duration-300" />
            <span className="text-xl text-slate-900 dark:text-white">Responder Já</span>
          </button>
          <div className="flex items-center gap-4">
            {/* Controls */}
            <div className="hidden md:flex items-center gap-2 border-r border-slate-200 dark:border-slate-800 pr-4 mr-2">
              <button 
                  onClick={toggleTheme}
                  className="p-2 text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label={tr('Alternar tema', 'Toggle theme', 'Cambiar tema')}
              >
                  {theme === 'light' ? <Moon size={18}/> : <Sun size={18} />}
              </button>
              <div className="flex gap-1">
                  {(['pt', 'en', 'es'] as Language[]).map((l) => (
                      <button
                          key={l}
                          onClick={() => setLang(l)}
                          className={`text-xs font-bold px-2 py-1 rounded transition-colors ${lang === l ? 'bg-slate-100 dark:bg-slate-800 text-brand-600 dark:text-brand-300' : 'text-slate-500 hover:text-slate-600 dark:hover:text-slate-200'}`}
                      >
                          {l.toUpperCase()}
                      </button>
                  ))}
              </div>
            </div>

            <div className="flex gap-3">
              <button 
                onClick={onNavigateToLogin}
                className="text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 font-medium text-sm transition-colors"
              >
                {tn.login}
              </button>
              <button 
                onClick={onNavigateToLogin}
                className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2 rounded-full font-semibold text-sm transition-all shadow-md hover:shadow-lg hover:shadow-brand-500/20 flex items-center gap-2"
              >
                {tn.startFree} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero (dez. 2026): título grande à esquerda, símbolo da marca recortado, ecrã real da caixa de entrada. Sem gradientes nem efeitos. */}
      <section className="relative pt-32 lg:pt-44 overflow-hidden">
        <div aria-hidden className="hidden lg:block absolute top-24 -right-24 w-[440px] h-[440px]">
          <RJSymbol size={440} />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-brand-600 dark:text-brand-300 text-base md:text-lg mb-6">
            {tr('Para micro, pequenas e médias empresas', 'For micro, small and medium-sized businesses', 'Para micro, pequeñas y medianas empresas')}
          </p>
          <h1 className="text-4xl md:text-6xl font-normal tracking-tight leading-[1.05] text-slate-900 dark:text-white max-w-4xl mb-8">
            {t.heroTitle}{' '}
            <span className="text-brand-600 dark:text-brand-300">{t.heroHighlight}</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-500 dark:text-slate-300 max-w-2xl leading-relaxed mb-10">
            {t.heroDesc}
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-16">
            <button onClick={onNavigateToLogin}
              className="bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-900 px-8 py-4 rounded-xl text-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
              {tr('Experimentar 7 dias grátis', 'Try it free for 7 days', 'Probar 7 días gratis')}
            </button>
            <span className="text-slate-500 dark:text-slate-400">{copy.noCard}.</span>
          </div>
        </div>

        {/* Ecrã da caixa de entrada, a entrar na faixa escura */}
        <div className="relative">
          <div aria-hidden className="absolute inset-x-0 bottom-0 top-1/3 bg-brand-800" />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <figure className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid md:grid-cols-[220px_1fr]">
              <figcaption className="sr-only">{tr('Exemplo da caixa de entrada do Responder Já com uma reclamação e duas avaliações.', 'Example of the Responder Já inbox with one complaint and two reviews.', 'Ejemplo de la bandeja de entrada de Responder Já con una reclamación y dos reseñas.')}</figcaption>
              <div aria-hidden className="hidden md:block bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 p-4 space-y-1 text-sm">
                <div className="flex items-center gap-2 mb-4 text-slate-900 dark:text-white"><RJSymbol size={22} /> Responder Já</div>
                {[tr('Caixa de entrada', 'Inbox', 'Bandeja de entrada'), tr('Avaliações', 'Reviews', 'Reseñas'), tr('Reclamações', 'Complaints', 'Reclamaciones'), tr('Redes sociais', 'Social media', 'Redes sociales'), tr('Painel', 'Dashboard', 'Panel')].map((l, i) => (
                  <div key={l} className={`px-3 py-2 rounded-lg ${i === 0 ? 'bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-200' : 'text-slate-500'}`}>{l}</div>
                ))}
              </div>
              <div aria-hidden className="p-4 sm:p-6">
                <div className="flex items-baseline gap-3 mb-4">
                  <span className="text-xl text-slate-900 dark:text-white">{tr('Caixa de entrada', 'Inbox', 'Bandeja de entrada')}</span>
                  <span className="text-sm text-slate-500">{tr('3 por tratar', '3 to handle', '3 pendientes')}</span>
                </div>
                <ul className="space-y-3">
                  {[
                    { src: tr('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones'), txt: tr('A conta veio com um prato que não pedimos.', 'The bill had a dish we did not order.', 'La cuenta traía un plato que no pedimos.'), tag: tr('Faltam 6 dias úteis', '6 working days left', 'Quedan 6 días hábiles'), cls: 'bg-amber-100 text-amber-800' },
                    { src: tr('Google · 2 estrelas', 'Google · 2 stars', 'Google · 2 estrellas'), txt: tr('Esperámos 40 minutos pela mesa com reserva.', 'We waited 40 minutes for a booked table.', 'Esperamos 40 minutos por la mesa reservada.'), tag: tr('Rascunho pronto', 'Draft ready', 'Borrador listo'), cls: 'bg-brand-50 text-brand-700' },
                    { src: tr('Google · 5 estrelas', 'Google · 5 stars', 'Google · 5 estrellas'), txt: tr('O melhor arroz de pato da zona, e o serviço…', 'The best duck rice around, and the service…', 'El mejor arroz con pato de la zona, y el servicio…'), tag: tr('Passar a post', 'Turn into a post', 'Convertir en post'), cls: 'bg-slate-100 text-slate-700' },
                  ].map((row) => (
                    <li key={row.src} className="border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div><p className="text-xs text-slate-500">{row.src}</p><p className="text-slate-900 dark:text-white">{row.txt}</p></div>
                      <span className={`self-start sm:self-center text-xs px-3 py-1 rounded-full whitespace-nowrap ${row.cls}`}>{row.tag}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </figure>
          </div>
        </div>
      </section>

      {/* Faixa escura: o que chega à caixa de entrada (blocos de tamanhos diferentes) */}
      <section id="livro-reclamacoes" className="bg-brand-800 text-white pt-16 pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl md:text-4xl font-normal mb-10 max-w-3xl">{tr('Uma caixa de entrada para tudo o que os clientes dizem.', 'One inbox for everything your customers say.', 'Una bandeja de entrada para todo lo que dicen sus clientes.')}</h2>
          <div className="grid lg:grid-cols-[1.55fr_1fr] gap-6">
            <article className="bg-brand-700/60 rounded-2xl p-8">
              <p className="text-amber-400 mb-3">{tr('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}</p>
              <h3 className="text-3xl font-normal mb-4">{tr('O prazo conta-se sozinho.', 'The deadline counts itself.', 'El plazo se cuenta solo.')}</h3>
              <p className="text-brand-100 leading-relaxed max-w-xl mb-8">{tr('Reencaminhe os emails do Livro de Reclamações Eletrónico e do Portal da Queixa. Cada reclamação aparece com os dias úteis que faltam dos 15 que a lei dá e um rascunho de resposta.', 'Forward the emails from the electronic Complaints Book (Livro de Reclamações) and Portal da Queixa. Each complaint shows how many of the 15 legal working days are left, with a draft reply.', 'Reenvíe los emails del Libro de Reclamaciones Electrónico y del Portal da Queixa. Cada reclamación muestra cuántos de los 15 días hábiles que da la ley quedan, con un borrador de respuesta.')}</p>
              <div aria-hidden className="flex gap-1.5 mb-3">
                {Array.from({ length: 15 }, (_, i) => <span key={i} className={`h-10 flex-1 max-w-[34px] rounded-md ${i < 9 ? 'bg-amber-400' : 'bg-brand-600'}`} />)}
              </div>
              <p className="text-sm text-brand-100">{tr('Exemplo: 9 de 15 dias úteis passados', 'Example: 9 of 15 working days gone', 'Ejemplo: 9 de 15 días hábiles transcurridos')}</p>
            </article>
            <div className="grid gap-6">
              <article className="bg-slate-100 text-slate-900 rounded-2xl p-8">
                <p className="text-brand-600 mb-3">{tr('Avaliações', 'Reviews', 'Reseñas')}</p>
                <h3 className="text-2xl font-normal mb-3">Google, Booking, TripAdvisor</h3>
                <p className="text-slate-500 dark:text-slate-500">{tr('Na língua do cliente. Publica só o que aprovar.', 'In the customer\'s language. Only what you approve gets posted.', 'En el idioma del cliente. Solo se publica lo que aprueba.')}</p>
              </article>
              <article className="bg-slate-100 text-slate-900 rounded-2xl p-8">
                <p className="text-brand-600 mb-3">{tr('Redes sociais', 'Social media', 'Redes sociales')}</p>
                <h3 className="text-2xl font-normal mb-3">{tr('Uma foto, cinco redes', 'One photo, five networks', 'Una foto, cinco redes')}</h3>
                <p className="text-slate-500 dark:text-slate-500">Instagram, Facebook, LinkedIn, X {tr('e', 'and', 'y')} TikTok.</p>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* Último artigo do blog: muda sozinho com cada artigo novo (latestArticle em BlogPage.tsx). */}
      {(() => {
        const a = latestArticle();
        return (
          <section className="py-16 border-b border-slate-200 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-[180px_1fr_auto] gap-6 md:items-center">
              <p className="text-brand-600 dark:text-brand-300">{tr('Do nosso blog', 'From our blog', 'De nuestro blog')}</p>
              <div lang="pt-PT">
                <h2 className="text-2xl md:text-3xl font-normal text-slate-900 dark:text-white mb-2">{a.title}</h2>
                <p className="text-slate-500 dark:text-slate-400 max-w-3xl">{a.description}</p>
              </div>
              <a href={`/blog/${a.slug}`} className="justify-self-start md:justify-self-end rounded-xl border-2 border-slate-900 dark:border-white px-6 py-3 text-slate-900 dark:text-white hover:bg-slate-900 hover:text-white dark:hover:bg-white dark:hover:text-slate-900 transition-colors">
                {tr('Ler o artigo', 'Read the article', 'Leer el artículo')}<span className="sr-only">: {a.title}</span>
              </a>
            </div>
          </section>
        );
      })()}

      {/* How it Works */}
      <section className="py-24 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white mb-4">{copy.howTitle}</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
              {copy.howDesc}
            </p>
          </div>

          <div className="grid md:grid-cols-4 gap-8">
            {steps.map((item, i) => (
              <div key={i} className="relative text-center group">
                <div className="w-16 h-16 mx-auto bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-6 transition-all duration-300 relative z-10">
                  <item.icon className="w-8 h-8 text-brand-600 dark:text-brand-400" />
                  <div className="absolute -top-2 -right-2 w-6 h-6 bg-brand-600 text-white rounded-full flex items-center justify-center text-xs font-bold border-2 border-white dark:border-slate-800">
                    {item.step}
                  </div>
                </div>
                {i !== steps.length - 1 && (
                  <div className="hidden md:block absolute top-8 left-1/2 w-full h-0.5 bg-slate-200 dark:bg-slate-700 -z-0"></div>
                )}
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2 group-hover:text-brand-600 transition-colors">{item.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400 text-sm font-medium mb-4">
              <Zap size={14} aria-hidden /> {tr('Funcionalidades', 'Features', 'Funciones')}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white mb-4">{copy.featuresTitle}</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
              {copy.featuresDesc}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, i) => (
              <div key={i} className="group p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-200 dark:hover:border-brand-800 transition-all duration-300 relative overflow-hidden">

                <div className="flex items-start justify-between mb-6 relative z-10">
                  <div className="w-12 h-12 bg-brand-50 dark:bg-brand-900/20 rounded-xl flex items-center justify-center text-brand-600 dark:text-brand-400 transition-transform duration-300">
                    <feature.icon size={24} />
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-700">
                    {feature.badge}
                  </span>
                </div>
                
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3 group-hover:text-brand-600 transition-colors relative z-10">{feature.title}</h3>
                <p className="text-slate-500 dark:text-slate-400 mb-6 leading-relaxed text-sm relative z-10">
                  {feature.description}
                </p>
                
                <ul className="space-y-3 relative z-10">
                  {feature.details.map((detail, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-200 transition-colors">
                      <CheckCircle2 className="w-4 h-4 text-brand-600 mt-0.5 flex-shrink-0" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-24 bg-slate-50 dark:bg-slate-900/50">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">{copy.benefitsTitle}</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400">{copy.benefitsDesc}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300">
              <div className="w-16 h-16 mx-auto bg-brand-100 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6">
                <TrendingUp size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Quem pesquisa vê', 'People searching see it', 'Quien busca lo ve')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('As respostas aparecem por baixo das avaliações no Google. Mostram como trata os clientes, também quando algo corre mal.', 'Replies appear under reviews on Google. They show how you treat customers, including when something goes wrong.', 'Las respuestas aparecen bajo las reseñas en Google. Muestran cómo trata a los clientes, también cuando algo sale mal.')}</p>
            </div>

            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300">
              <div className="w-16 h-16 mx-auto bg-brand-100 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6">
                <Clock size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Menos tempo ao teclado', 'Less time typing', 'Menos tiempo escribiendo')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('A IA escreve o rascunho, em português, inglês ou espanhol. Só tem de rever e aprovar.', 'The AI writes the draft, in Portuguese, English or Spanish. You just review and approve.', 'La IA escribe el borrador, en portugués, inglés o español. Solo tiene que revisar y aprobar.')}</p>
            </div>

            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300">
              <div className="w-16 h-16 mx-auto bg-amber-100 dark:bg-amber-900/30 rounded-2xl flex items-center justify-center text-amber-700 dark:text-amber-400 mb-6">
                <Award size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Clientes ouvidos', 'Customers heard', 'Clientes escuchados')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('Uma resposta no próprio dia mostra a quem reclamou que alguém leu o que escreveu.', 'A same-day reply shows the person who complained that someone read what they wrote.', 'Una respuesta el mismo día muestra a quien se quejó que alguien leyó lo que escribió.')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <div className="bg-white dark:bg-slate-950">
         <PricingSection lang={lang} onSelectPlan={onNavigateToLogin} />
      </div>
      
      {/* CTA Bottom */}
      <section className="py-24 bg-brand-900 text-white relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 text-center relative z-10">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">{copy.ctaTitle}</h2>
          <p className="text-xl text-brand-100 mb-10 max-w-2xl mx-auto">
            {copy.ctaDesc}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <button 
              onClick={onNavigateToLogin}
              className="bg-white text-brand-900 hover:bg-brand-50 px-8 py-4 rounded-xl text-lg font-bold shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2"
            >
              <Zap size={20} />
              {copy.ctaPrimary}
            </button>
            <button 
              onClick={onNavigateToAbout}
              className="bg-brand-800/50 border border-brand-700 text-white hover:bg-brand-800 px-8 py-4 rounded-xl text-lg font-bold transition-all"
            >
              {copy.ctaSecondary}
            </button>
          </div>
          
          <div className="mt-12 flex items-center justify-center gap-8 text-brand-200 text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} /> {copy.freeTrial}
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} /> {copy.noCard}
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} /> {copy.support}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 py-12 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <Logo className="w-6 h-6 text-slate-500" />
            <span className="text-lg font-bold text-slate-200">Responder Já</span>
          </div>
          <div className="text-sm">
            © {new Date().getFullYear()} Responder Já · Amplia Solutions
          </div>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
             <a href="/blog" className="hover:text-white transition-colors">
               Blog
             </a>
             {onNavigateToAbout && (
                <button onClick={onNavigateToAbout} className="hover:text-white transition-colors">
                    {copy.aboutUs}
                </button>
             )}
             {onNavigateToPrivacy ? (
               <button onClick={onNavigateToPrivacy} className="hover:text-white transition-colors">
                 {copy.privacy}
               </button>
             ) : (
               <button className="hover:text-white transition-colors">{copy.privacy}</button>
             )}
             {onNavigateToTerms ? (
               <button onClick={onNavigateToTerms} className="hover:text-white transition-colors">
                 {copy.terms}
               </button>
             ) : (
               <button className="hover:text-white transition-colors">{copy.terms}</button>
             )}
             {onNavigateToCookies && (
               <button onClick={onNavigateToCookies} className="hover:text-white transition-colors">
                 {copy.cookies}
               </button>
             )}
             {/* 30/11/2026: identificação do prestador (DL 7/2004) nos Termos, acessibilidade e Livro de Reclamações. */}
             {onNavigateToTerms && (
               <button onClick={() => goToLegalId(() => onNavigateToTerms())} className="hover:text-white transition-colors">
                 {tr('Identificação legal', 'Legal information', 'Información legal')}
               </button>
             )}
             <a href="/acessibilidade" className="hover:text-white transition-colors">
               {tr('Acessibilidade', 'Accessibility', 'Accesibilidad')}
             </a>
             <a href="/apagar-conta" className="hover:text-white transition-colors">
               {tr('Apagar a conta', 'Delete your account', 'Eliminar la cuenta')}
             </a>
             <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
               {tr('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}
             </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

// Helper Icon for steps
const SettingsIcon = ({ className }: { className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width="24" 
    height="24" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.72v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
    <circle cx="12" cy="12" r="3"/>
  </svg>
);

export default LandingPage;
