
import React from 'react';
import { useT } from '../utils/i18n';
import { BarChart3, Clock, CheckCircle2, ArrowRight, ShieldCheck, Sun, Moon, Info, Zap, Share2, MessageSquare, Globe, Smartphone, TrendingUp, Award, Bot, Megaphone, BookOpenCheck, Mail, CalendarClock } from 'lucide-react';
import { AiMark as Sparkles } from './Logo';
import { translations, Language } from '../utils/translations';
import { Theme } from '../App';
import PricingSection from './PricingSection';
import { goToLegalId } from './PublicChrome';
import { Logo } from './Logo';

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
      <nav className="fixed w-full z-50 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap justify-between items-center">
          <button type="button" aria-label={tr('Responder Já — voltar ao início da página', 'Responder Já — back to the top of the page', 'Responder Já — volver al inicio de la página')} className="flex items-center gap-2 group cursor-pointer" onClick={() => window.scrollTo(0,0)}>
            <Logo className="w-8 h-8 group-hover:rotate-12 transition-transform duration-300" />
            <span className="text-xl font-bold text-slate-900 dark:text-white bg-clip-text text-transparent bg-gradient-to-r from-brand-600 to-purple-600">Responder Já</span>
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
                          className={`text-xs font-bold px-2 py-1 rounded transition-colors ${lang === l ? 'bg-slate-100 dark:bg-slate-800 text-brand-600 dark:text-brand-400' : 'text-slate-500 hover:text-slate-600 dark:hover:text-slate-200'}`}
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
                className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2 rounded-full font-semibold text-sm transition-all shadow-md hover:shadow-lg hover:shadow-brand-500/20 hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-2"
              >
                {tn.startFree} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-48 lg:pb-32 overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-tr from-brand-500/20 to-purple-500/20 rounded-full blur-[120px] -z-10 animate-pulse-slow"></div>
        
        <div className="max-w-5xl mx-auto px-4 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-sm font-medium mb-8 animate-fade-in-up hover:border-brand-300 transition-colors shadow-sm">
            <Sparkles size={14} className="text-brand-500" />
            <span className="bg-gradient-to-r from-brand-600 to-purple-600 bg-clip-text text-transparent font-bold">{copy.badgePrefix}</span> {copy.badgeText}
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-slate-900 dark:text-white mb-8 leading-tight animate-fade-in-up" style={{animationDelay: '0.1s'}}>
            {t.heroTitle} <br/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-600 via-blue-600 to-purple-600">{t.heroHighlight}</span>
          </h1>
          
          <p className="text-xl text-slate-600 dark:text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed animate-fade-in-up" style={{animationDelay: '0.2s'}}>
            {t.heroDesc}
          </p>
          
          <div className="flex flex-col sm:flex-row justify-center gap-4 mb-16 animate-fade-in-up" style={{animationDelay: '0.3s'}}>
            <button 
              onClick={onNavigateToLogin}
              className="group flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-8 py-4 rounded-xl font-bold text-lg transition-all shadow-xl hover:shadow-brand-500/25 hover:-translate-y-1 active:translate-y-0"
            >
              {t.ctaPrimary}
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
              onClick={onNavigateToAbout}
              className="flex items-center justify-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-8 py-4 rounded-xl font-bold text-lg transition-all hover:-translate-y-1 active:translate-y-0 shadow-sm"
            >
              <Info size={20} />
              {copy.learnMore}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 max-w-4xl mx-auto border-t border-slate-200 dark:border-slate-800 pt-12 animate-fade-in-up" style={{animationDelay: '0.4s'}}>
            {[
                // RJ-4.5: antes "15h+ poupadas", "15+ plataformas" e "4.9/5 de rating" — números sem base.
                // 30/11/2026: «3 propostas» não era verdade: gera 1 resposta e pode refazer até 3 vezes.
                { val: lang === "en" ? "Up to 3" : lang === "es" ? "Hasta 3" : "Até 3", label: copy.stats[0] },
                { val: "PT · EN · ES", label: copy.stats[1] },
                { val: "Google", label: copy.stats[2] },
                { val: lang === "en" ? "7 days" : lang === "es" ? "7 días" : "7 dias", label: copy.stats[3] },
            ].map((stat, i) => (
                <div key={i} className="text-center group cursor-default">
                    <p className="text-3xl font-bold text-slate-900 dark:text-white mb-1 group-hover:text-brand-600 transition-colors">{stat.val}</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{stat.label}</p>
                </div>
            ))}
          </div>
        </div>
      </section>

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
                <div className="w-16 h-16 mx-auto bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 relative z-10 group-hover:shadow-md">
                  <item.icon className="w-8 h-8 text-brand-600 dark:text-brand-400" />
                  <div className="absolute -top-2 -right-2 w-6 h-6 bg-brand-600 text-white rounded-full flex items-center justify-center text-xs font-bold border-2 border-white dark:border-slate-800">
                    {item.step}
                  </div>
                </div>
                {i !== steps.length - 1 && (
                  <div className="hidden md:block absolute top-8 left-1/2 w-full h-0.5 bg-gradient-to-r from-slate-200 to-transparent dark:from-slate-700 -z-0"></div>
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
              <div key={i} className="group p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-200 dark:hover:border-brand-800 hover:shadow-xl hover:shadow-brand-500/5 transition-all duration-300 relative overflow-hidden">
                {/* Decorative blob on hover */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-brand-500/5 rounded-bl-full translate-x-full -translate-y-full group-hover:translate-x-0 group-hover:translate-y-0 transition-transform duration-500"></div>

                <div className="flex items-start justify-between mb-6 relative z-10">
                  <div className="w-12 h-12 bg-brand-50 dark:bg-brand-900/20 rounded-xl flex items-center justify-center text-brand-600 dark:text-brand-400 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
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

      {/* Livro de Reclamações: obrigatório para quem tem atendimento ao público, com prazo legal de resposta. */}
      <section id="livro-reclamacoes" className="py-20 bg-brand-800 text-white">
        <div className="max-w-6xl mx-auto px-4 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-brand-100 text-sm font-medium mb-4">
              <BookOpenCheck size={14} aria-hidden /> {tr('Livro de Reclamações', 'Complaints Book', 'Libro de Reclamaciones')}
            </p>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">{tr('Responda às reclamações dentro do prazo', 'Answer complaints on time', 'Responda a las reclamaciones dentro del plazo')}</h2>
            <p className="text-lg text-brand-100">{tr('O Livro de Reclamações Eletrónico e o Portal da Queixa avisam por email. O Responder Já junta esses avisos, conta os 15 dias úteis que a lei dá para responder e prepara o rascunho com a IA.', 'The electronic Complaints Book (Livro de Reclamações) and Portal da Queixa send notices by email. Responder Já gathers them, counts the 15 working days the law allows for a reply and drafts it with AI.', 'El Libro de Reclamaciones Electrónico y el Portal da Queixa avisan por email. Responder Já reúne esos avisos, cuenta los 15 días hábiles que da la ley para responder y prepara el borrador con la IA.')}</p>
          </div>
          <ol className="space-y-4">
            {[
              { icon: Mail, text: tr('Reencaminhe para o Responder Já os emails dos avisos (uma regra no Gmail, uma vez).', 'Forward the notice emails to Responder Já (one Gmail rule, once).', 'Reenvíe a Responder Já los emails de aviso (una regla en Gmail, una sola vez).') },
              { icon: CalendarClock, text: tr('Cada reclamação aparece com o último dia para responder.', 'Each complaint shows the last day to reply.', 'Cada reclamación aparece con el último día para responder.') },
              { icon: Bot, text: tr('A IA prepara o rascunho. Revê, responde na plataforma e marca como respondida.', 'The AI drafts the reply. You review it, answer on the platform and mark it as answered.', 'La IA prepara el borrador. Usted lo revisa, responde en la plataforma y la marca como respondida.') },
            ].map(({ icon: Icon, text }, k) => (
              <li key={k} className="flex gap-4 items-start bg-white/10 rounded-2xl p-5">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-white text-brand-700 flex items-center justify-center"><Icon size={20} aria-hidden /></span>
                <span className="text-white/90">{text}</span>
              </li>
            ))}
          </ol>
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
            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300 hover:-translate-y-1">
              <div className="w-16 h-16 mx-auto bg-brand-100 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6">
                <TrendingUp size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Quem pesquisa vê', 'People searching see it', 'Quien busca lo ve')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('As respostas aparecem por baixo das avaliações no Google. Mostram como trata os clientes, também quando algo corre mal.', 'Replies appear under reviews on Google. They show how you treat customers, including when something goes wrong.', 'Las respuestas aparecen bajo las reseñas en Google. Muestran cómo trata a los clientes, también cuando algo sale mal.')}</p>
            </div>

            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300 hover:-translate-y-1">
              <div className="w-16 h-16 mx-auto bg-blue-100 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 mb-6">
                <Clock size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Menos tempo ao teclado', 'Less time typing', 'Menos tiempo escribiendo')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('A IA escreve o rascunho, em português, inglês ou espanhol. Só tem de rever e aprovar.', 'The AI writes the draft, in Portuguese, English or Spanish. You just review and approve.', 'La IA escribe el borrador, en portugués, inglés o español. Solo tiene que revisar y aprobar.')}</p>
            </div>

            <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all duration-300 hover:-translate-y-1">
              <div className="w-16 h-16 mx-auto bg-purple-100 dark:bg-purple-900/30 rounded-2xl flex items-center justify-center text-purple-600 dark:text-purple-400 mb-6">
                <Award size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{tr('Clientes ouvidos', 'Customers heard', 'Clientes escuchados')}</h3>
              <p className="text-slate-500 dark:text-slate-400">{tr('Clientes sentem-se ouvidos com respostas rápidas e profissionais.', 'Customers feel heard with fast, professional replies.', 'Los clientes se sienten escuchados con respuestas rápidas y profesionales.')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <div className="bg-white dark:bg-slate-950">
         <PricingSection lang={lang} onSelectPlan={onNavigateToLogin} />
      </div>
      
      {/* CTA Bottom */}
      <section className="py-24 bg-gradient-to-br from-brand-900 via-brand-800 to-purple-900 text-white relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 text-center relative z-10">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">{copy.ctaTitle}</h2>
          <p className="text-xl text-brand-100 mb-10 max-w-2xl mx-auto">
            {copy.ctaDesc}
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <button 
              onClick={onNavigateToLogin}
              className="bg-white text-brand-900 hover:bg-brand-50 px-8 py-4 rounded-xl text-lg font-bold shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all flex items-center justify-center gap-2"
            >
              <Zap size={20} />
              {copy.ctaPrimary}
            </button>
            <button 
              onClick={onNavigateToAbout}
              className="bg-brand-800/50 backdrop-blur-sm border border-brand-700 text-white hover:bg-brand-800 px-8 py-4 rounded-xl text-lg font-bold transition-all hover:-translate-y-1"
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
