import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useT } from '../utils/i18n';
import { PublicHeader, PublicFooter, type PublicTarget } from './PublicChrome';

type BlogArticle = {
  slug: string;
  title: string;
  description: string;
  coverImage: string;
  readTime: string;
  content: string[];
};

const BLOG_ARTICLES: BlogArticle[] = [
  {
    slug: 'como-responder-reviews-negativas-google',
    title: 'Como responder a avaliações negativas no Google',
    description:
      'Guia prático para responder avaliações negativas no Google com empatia, método e impacto em SEO local.',
    coverImage: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1200&q=80',
    readTime: '6 min',
    content: [
      'Avaliações negativas não são o fim da reputação de uma empresa. Na verdade, podem tornar-se uma oportunidade de mostrar profissionalismo e capacidade de resolver problemas.',
      'O primeiro passo é responder rapidamente e com tom humano. Evite respostas defensivas. Agradeça o feedback, reconheça o problema e explique qual o próximo passo para corrigir a situação.',
      'No contexto de SEO local, responder avaliações com consistência ajuda o Google a perceber que o perfil está ativo. Isso pode melhorar a visibilidade no Google Maps, especialmente quando há volume de interações recentes.',
      'Use uma estrutura simples: agradecer + reconhecer + solução + convite a continuar a conversa em privado. Esta fórmula reduz conflito público e aumenta hipóteses de recuperação do cliente.',
      'Automatizar este processo com IA acelera equipas pequenas, mas deve existir aprovação humana antes de publicar. A combinação de velocidade com revisão garante qualidade e autenticidade.',
    ],
  },
  {
    slug: 'seo-local-restaurantes-portugal',
    title: 'SEO local para restaurantes em Portugal',
    description:
      'Estratégia de SEO local para restaurantes portugueses: Google Business Profile, avaliações e sinais de confiança.',
    coverImage: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
    readTime: '7 min',
    content: [
      'Para restaurantes em Portugal, o SEO local começa no Google Business Profile: categoria correta, horário atualizado, fotos de qualidade e descrição com palavras-chave locais.',
      'As avaliações têm impacto direto na decisão de visita. Quanto mais respostas úteis e contextualizadas, maior a perceção de confiança do utilizador e dos motores de busca.',
      'Inclua termos naturais como "restaurante em Lisboa" ou "comida tradicional no Porto" quando fizer sentido na resposta. Evite repetir palavras-chave de forma artificial.',
      'Também é importante manter consistência NAP (nome, morada, telefone) em diretórios e redes sociais. Inconsistências reduzem a confiança algorítmica.',
      'Uma rotina semanal de resposta a avaliações, atualização de fotos e análise de métricas costuma trazer ganhos visíveis em impressões e cliques no mapa.',
    ],
  },
  {
    slug: 'automatizar-gestao-reputacao-online',
    title: 'Automatizar gestão de reputação online',
    description:
      'Como automatizar a gestão de reputação online sem perder autenticidade na comunicação com clientes.',
    coverImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
    readTime: '8 min',
    content: [
      'Automatizar reputação online é deixar de depender de processos manuais para monitorizar avaliações, sugerir respostas e acompanhar resultados.',
      'Um bom fluxo inclui: recolha centralizada de avaliações, classificação de sentimento, proposta de resposta por IA e aprovação antes de publicação.',
      'Para PME, isto reduz o tempo operacional e melhora consistência de tom. Em vez de responder de forma reativa, a equipa atua com processo.',
      'Outro benefício é aprender com as edições humanas. Quando a equipa ajusta respostas, o sistema pode guardar padrões e evoluir sugestões futuras.',
      'A automação não substitui a marca. Ela remove fricção, acelera decisões e cria espaço para relações mais estratégicas com os clientes.',
    ],
  },
];

interface BlogPageProps {
  onNavigate: (v: PublicTarget) => void;
}

// Blog com o mesmo cabeçalho, rodapé e cartões da página inicial. Os artigos estão só em português.
const BlogPage: React.FC<BlogPageProps> = ({ onNavigate }) => {
  const t = useT();
  const path = typeof window !== 'undefined' ? window.location.pathname : '/blog';
  const slug = path.startsWith('/blog/') ? path.replace('/blog/', '') : null;
  const article = slug ? BLOG_ARTICLES.find((item) => item.slug === slug) : null;
  const ptOnly = t('', 'Articles are in Portuguese.', 'Los artículos están en portugués.');

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
      <PublicHeader onNavigate={onNavigate} backLabel={t('Voltar ao início', 'Back to home', 'Volver al inicio')} />

      {article ? (
        <article className="py-16">
          <div className="max-w-3xl mx-auto px-4">
            <a href="/blog" className="inline-flex items-center gap-1 mb-8 text-sm font-medium text-brand-600 hover:text-brand-700">
              <ArrowLeft size={16} aria-hidden /> {t('Todos os artigos', 'All articles', 'Todos los artículos')}
            </a>
            <p className="text-sm font-bold uppercase tracking-wider text-brand-600 mb-3">Blog · {t(`${article.readTime} de leitura`, `${article.readTime} read`, `${article.readTime} de lectura`)}</p>
            <h1 className="text-4xl md:text-5xl font-bold mb-4" lang="pt-PT">{article.title}</h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 mb-8" lang="pt-PT">{article.description}</p>
            <img src={article.coverImage} alt="" className="w-full h-64 md:h-80 object-cover rounded-2xl mb-10 shadow-sm" loading="lazy" decoding="async" />
            <div className="space-y-5 text-lg leading-relaxed text-slate-700 dark:text-slate-300" lang="pt-PT">
              {article.content.map((paragraph, idx) => (<p key={idx}>{paragraph}</p>))}
            </div>
            <div className="mt-14 rounded-2xl bg-brand-50 dark:bg-brand-900/30 border border-brand-100 dark:border-brand-800 p-8 text-center">
              <h2 className="text-2xl font-bold mb-2">{t('Responda às avaliações com a ajuda da IA', 'Reply to reviews with help from AI', 'Responda a las reseñas con ayuda de la IA')}</h2>
              <p className="text-slate-600 dark:text-slate-300 mb-6">{t('7 dias grátis, sem cartão.', '7 days free, no card.', '7 días gratis, sin tarjeta.')}</p>
              <button type="button" onClick={() => onNavigate('register')} className="rounded-full bg-brand-600 hover:bg-brand-700 px-8 py-3 font-bold text-white">{t('Testar Grátis', 'Try for free', 'Probar gratis')}</button>
            </div>
          </div>
        </article>
      ) : (
        <>
          <section className="py-16 bg-slate-50 dark:bg-slate-900/50">
            <div className="max-w-3xl mx-auto px-4 text-center">
              <p className="text-sm font-bold uppercase tracking-wider text-brand-600 mb-3">Blog</p>
              <h1 className="text-4xl md:text-5xl font-bold mb-4">{t('Avaliações e reputação, sem complicar', 'Reviews and reputation, made simple', 'Reseñas y reputación, sin complicaciones')}</h1>
              <p className="text-lg text-slate-600 dark:text-slate-300">{t('Guias práticos para responder às avaliações e cuidar da reputação do seu negócio.', 'Practical guides to replying to reviews and looking after your business reputation.', 'Guías prácticas para responder a las reseñas y cuidar la reputación de su negocio.')} {ptOnly}</p>
            </div>
          </section>
          <section className="py-16">
            <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-3 gap-8">
              {BLOG_ARTICLES.map((item) => (
                <a key={item.slug} href={`/blog/${item.slug}`} className="group bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden hover:shadow-md transition-all duration-300 hover:-translate-y-1">
                  <img src={item.coverImage} alt="" className="w-full h-44 object-cover" loading="lazy" decoding="async" />
                  <div className="p-6">
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-600 mb-2">{t(`${item.readTime} de leitura`, `${item.readTime} read`, `${item.readTime} de lectura`)}</p>
                    <h2 className="text-xl font-bold mb-2 group-hover:text-brand-600" lang="pt-PT">{item.title}</h2>
                    <p className="text-slate-600 dark:text-slate-300" lang="pt-PT">{item.description}</p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </>
      )}

      <PublicFooter onNavigate={onNavigate} />
    </div>
  );
};

export const blogArticles = BLOG_ARTICLES;
export default BlogPage;
