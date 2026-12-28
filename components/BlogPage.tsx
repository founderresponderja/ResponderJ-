import React from 'react';
import { Newspaper } from 'lucide-react';
import { useT } from '../utils/i18n';
import { navegar } from '../utils/navegar';
import { PageHero, FOOTER_PAGE_BG, type PublicTarget } from './PublicChrome';

// Ordem: o mais recente primeiro. A página inicial mostra o primeiro (o mais recente por publishedAt).
// Parágrafos que começam por «## » são subtítulos.
export type BlogArticle = {
  slug: string;
  publishedAt: string; // AAAA-MM-DD
  updatedAt: string; // AAAA-MM-DD, só quando o texto do artigo muda
  /** Para o Google: título até 60 caracteres e descrição até 160. Na página ficam os completos. */
  seoTitle: string;
  seoDescription: string;
  title: string;
  description: string;
  coverImage: string;
  readTime: string;
  content: string[];
};

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    slug: "automatizar-gestao-reputacao-online",
    publishedAt: "2026-12-09",
    updatedAt: "2026-12-09",
    seoTitle: "Livro de Reclamações e avaliações: como responder a tudo",
    seoDescription: "Reclamações no Livro Eletrónico, avaliações no Google e no Booking: um método simples para uma PME responder a tudo a tempo, com ajuda da IA.",
    title: "Livro de Reclamações e avaliações online: como não deixar nenhuma sem resposta",
    description: "Reclamações no Livro Eletrónico, avaliações no Google e no Booking, emails: um método simples para PME responderem a tudo a tempo, com ajuda da IA e sem perder a voz do negócio.",
    coverImage: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80",
    readTime: "3 min",
    content: [
      "Segunda-feira de manhã. Há uma reclamação no Livro de Reclamações Eletrónico desde quinta, duas avaliações novas no Google e uma no Booking que ninguém viu. Nada disto é o trabalho principal de quem gere uma pequena empresa, mas tudo isto fica à vista de quem procura o negócio.",
      "## Onde chegam as queixas",
      "Numa PME típica, as críticas entram por pelo menos quatro portas: o Livro de Reclamações (em papel ou eletrónico), o Portal da Queixa, as avaliações do Google e as das plataformas do setor, como o Booking ou o TripAdvisor. Cada uma tem as suas regras, o seu sítio para responder e, no caso do Livro de Reclamações, um prazo legal.",
      "## O prazo que não pode falhar",
      "Uma reclamação feita no Livro de Reclamações Eletrónico tem de ter resposta ao consumidor no prazo de 15 dias úteis a contar da sua apresentação. A regra vem do Decreto-Lei n.º 74/2017, que alterou o regime do Livro de Reclamações. Quinze dias úteis parecem muito até coincidirem com férias, um feriado ou uma semana de inventário.",
      "As avaliações online não têm prazo na lei, mas têm um prazo prático: quem lê uma crítica sem resposta há três semanas conclui que ninguém está a ouvir.",
      "## O que vale a pena automatizar",
      "Juntar tudo num só sítio. Reencaminhar os avisos do Livro de Reclamações e do Portal da Queixa para uma única caixa poupa a ronda diária por cinco sites.",
      "Ordenar por urgência. Primeiro o que tem prazo legal, depois as avaliações de uma e duas estrelas, por fim os elogios.",
      "Preparar o primeiro rascunho. É aqui que a IA mais ajuda: lê a reclamação, percebe a língua do cliente e propõe uma resposta no tom que definiu para o seu negócio.",
      "## O que não deve ser automático",
      "Publicar. Uma resposta a uma reclamação pode ter consequências, e quem conhece o caso é quem esteve lá. A IA não sabe se o prato foi mesmo trocado ou se a encomenda saiu atrasada. Se o rascunho inventar uma explicação, apague-a.",
      "Prometer compensações. Ofertas e reembolsos decidem-se caso a caso, de preferência em privado.",
      "## Uma rotina de 15 minutos",
      "Duas vezes por semana, abra a caixa única, trate primeiro o que tem prazo, aprove ou corrija os rascunhos das avaliações e marque o que ficou respondido. Se uma reclamação se repete, o problema não está na resposta: está no serviço, e vale mais resolvê-lo.",
      "## Como o Responder Já ajuda",
      "O Responder Já junta as avaliações do Google (por ligação direta) e as reclamações do Livro de Reclamações Eletrónico e do Portal da Queixa (reencaminhando os emails dos avisos). Cada reclamação aparece com os dias úteis que faltam e com um rascunho de resposta. Nada é publicado sem a sua aprovação.",
    ],
  },
  {
    slug: "como-responder-reviews-negativas-google",
    publishedAt: "2026-12-09",
    updatedAt: "2026-12-09",
    seoTitle: "Como responder a uma avaliação negativa no Google",
    seoDescription: "Um método em quatro passos para responder a críticas no Google sem discutir com o cliente, com exemplos para restaurantes, oficinas e clínicas.",
    title: "Como responder a uma avaliação negativa no Google (com exemplos)",
    description: "Um método em quatro passos para responder a críticas no Google sem discutir com o cliente, com exemplos para restaurantes, oficinas e clínicas.",
    coverImage: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1200&q=80",
    readTime: "3 min",
    content: [
      "Uma avaliação de uma estrela chega quase sempre na pior altura: ao fecho, com a cabeça noutro lado. A vontade é responder logo, e é aí que muitas respostas correm mal.",
      "## Para quem escreve a resposta",
      "A resposta não é só para o cliente que se queixou. Depois de aprovada pelo Google, fica pública por baixo da avaliação, em nome do negócio, e o autor recebe um aviso. Quem está a decidir onde jantar hoje lê a crítica e a sua resposta, e decide pelo tom.",
      "O Google revê cada resposta antes de a mostrar. Normalmente é questão de minutos, mas pode demorar bastante mais. Por isso, escreva como se fosse ficar lá para sempre: fica.",
      "## Quatro passos",
      "1. Trate a pessoa pelo nome e agradeça o tempo que levou a escrever.",
      "2. Diga o que aconteceu do seu lado, numa frase. Se não sabe, diga que vai confirmar.",
      "3. Ofereça uma saída concreta: um contacto direto, o nome de quem resolve, um convite para voltar.",
      "4. Pare. Três ou quatro frases chegam. Respostas longas parecem defesas.",
      "## Exemplo: espera longa num restaurante",
      "Avaliação: «Esperámos 40 minutos com reserva. Ninguém explicou nada.»",
      "Resposta: «Marta, obrigado por nos contar. Com reserva, não devia ter esperado 40 minutos, e devíamos ter explicado o atraso. Se nos der outra oportunidade, ligue para o restaurante e peça pelo Rui, que trata da sala.»",
      "## Exemplo: uma oficina",
      "Avaliação: «O carro ficou pronto dois dias depois do combinado.»",
      "Resposta: «Sr. Paulo, tem razão: o prazo era quarta e o carro só ficou pronto sexta. A peça chegou tarde e devíamos ter avisado logo. Já mudámos a forma de confirmar encomendas. Obrigado pela paciência.»",
      "A frase sobre a mudança só deve lá estar se a mudança for real.",
      "## Clínicas e consultórios: cuidado redobrado",
      "Numa clínica, a resposta nunca deve confirmar que a pessoa é sua cliente nem referir consultas, tratamentos ou datas. Uma frase como «Lamentamos a experiência descrita. Pedimos que nos contacte pelo telefone da clínica para analisarmos a situação» protege o doente e o consultório.",
      "## O que evitar",
      "Copiar a mesma resposta para todas as críticas. Quem percorre as avaliações nota logo.",
      "Discutir factos em público. Se o cliente está enganado, explique uma vez, com calma, e convide-o a falar em privado.",
      "Prometer descontos na resposta. Abre a porta a críticas feitas só para os pedir.",
      "## Quando a avaliação parece falsa",
      "Se a avaliação não corresponde a nenhum cliente ou viola as regras do Google, pode pedir que seja analisada a partir do Perfil da Empresa. Enquanto isso, responda com uma frase neutra: quem lê vê que o negócio está atento.",
      "## Como o Responder Já ajuda",
      "O Responder Já recebe as avaliações do Google sozinho e prepara a resposta na língua do cliente, seguindo o tom que definir para o negócio. Revê, corrige se for preciso e aprova. Só depois é publicada.",
    ],
  },
  {
    slug: "seo-local-restaurantes-portugal",
    publishedAt: "2026-12-09",
    updatedAt: "2026-12-09",
    seoTitle: "SEO local para restaurantes: aparecer no Google Maps",
    seoDescription: "O Google ordena os resultados locais por relevância, distância e notoriedade. O que um restaurante pode melhorar em cada um, sem contratar uma agência.",
    title: "SEO local para restaurantes: o que conta para aparecer no Google Maps",
    description: "O Google ordena os resultados locais por relevância, distância e notoriedade. O que um restaurante pode melhorar em cada um, sem contratar uma agência.",
    coverImage: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80",
    readTime: "3 min",
    content: [
      "Quando alguém escreve «restaurante perto de mim» no telemóvel, o Google mostra três ou quatro sítios no mapa antes de qualquer outro resultado. Estar nessa lista vale mais do que qualquer anúncio para um restaurante de bairro.",
      "## Os três critérios do Google",
      "O próprio Google explica que ordena os resultados locais por três critérios: relevância (se o perfil corresponde ao que a pessoa procura), distância (a que distância está o negócio de quem pesquisa) e notoriedade (quão conhecido é o negócio). Na notoriedade entram, entre outros, os sites que falam de si e o número de avaliações.",
      "A distância não se muda. As outras duas, sim.",
      "## Relevância: um perfil completo",
      "Escolha a categoria principal com cuidado: «Restaurante português» diz mais do que «Restaurante». Junte categorias secundárias só se forem verdade.",
      "Mantenha o horário certo, incluindo feriados e férias. Um cliente que encontra a porta fechada à hora que o Google dizia aberta escreve uma avaliação.",
      "Ponha a ementa ou o link para ela, e fotografias recentes da sala, dos pratos e da fachada. Fotografias do telemóvel, com boa luz, servem perfeitamente.",
      "Na descrição, escreva como fala com os clientes: o que serve, o bairro, o que o distingue. Não encha de palavras-chave.",
      "## Notoriedade: avaliações e respostas",
      "Segundo o Google, mais avaliações e boas classificações podem ajudar a posição local, e respostas úteis às avaliações ajudam o negócio a destacar-se. Isto não se compra: constrói-se pedindo avaliações aos clientes satisfeitos e respondendo a todas, boas e más.",
      "Um cartão com um código QR para a página de avaliações, junto à conta, resulta melhor do que pedir de passagem.",
      "## Coerência em todo o lado",
      "O nome, a morada e o telefone devem ser iguais no Google, no site, no Facebook, no Instagram e nas plataformas de reservas. Pequenas diferenças, como «R.» num sítio e «Rua» noutro, não fazem mal; um número de telefone antigo num diretório faz.",
      "## Uma rotina semanal de 20 minutos",
      "Responder às avaliações da semana. Publicar uma fotografia nova ou uma novidade no Perfil da Empresa. Confirmar o horário dos próximos feriados. Ver nas estatísticas do perfil quantas pessoas pediram direções ou ligaram.",
      "## Como o Responder Já ajuda",
      "A parte que mais tempo leva, responder às avaliações, é a que o Responder Já simplifica: as avaliações do Google entram sozinhas, a IA prepara a resposta e o dono aprova. As melhores avaliações podem também passar a posts para as redes sociais.",
    ],
  },
];

interface BlogPageProps {
  /** O endereço, quando não há navegador (HTML para os motores de busca). */
  path?: string;
  onBack: () => void;
  onNavigate: (v: PublicTarget) => void;
}

// Blog com o mesmo cabeçalho, rodapé e cartões da página inicial. Os artigos estão só em português.
const BlogPage: React.FC<BlogPageProps> = ({ path: given, onBack, onNavigate }) => {
  const t = useT();
  const path = given ?? (typeof window !== 'undefined' ? window.location.pathname : '/blog');
  const slug = path.startsWith('/blog/') ? path.replace('/blog/', '') : null;
  const article = slug ? BLOG_ARTICLES.find((item) => item.slug === slug) : null;
  const ptOnly = t('', 'Articles are in Portuguese.', 'Los artículos están en portugués.');

  return (
    <div className={FOOTER_PAGE_BG}>
      <PageHero
        onBack={article ? () => navegar('/blog') : onBack}
        icon={Newspaper}
        title={article ? article.title : 'Blog'}
        titleLang={article ? 'pt-PT' : undefined}
        subtitle={t('Guias práticos para responder às avaliações e cuidar da reputação do seu negócio.', 'Practical guides to replying to reviews and looking after your business reputation.', 'Guías prácticas para responder a las reseñas y cuidar la reputación de su negocio.') + (ptOnly ? ` ${ptOnly}` : '')}
      />

      {article ? (
        <article className="py-16">
          <div className="max-w-3xl mx-auto px-4">
            <p className="text-sm font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300 mb-3">Blog · {t(`${article.readTime} de leitura`, `${article.readTime} read`, `${article.readTime} de lectura`)}</p>
            <p className="text-lg text-slate-600 dark:text-slate-300 mb-8" lang="pt-PT">{article.description}</p>
            <img src={article.coverImage} alt="" className="w-full h-64 md:h-80 object-cover rounded-2xl mb-10 shadow-sm" loading="lazy" decoding="async" />
            <div className="space-y-5 text-lg leading-relaxed text-slate-700 dark:text-slate-300" lang="pt-PT">
              {article.content.map((paragraph, idx) => paragraph.startsWith('## ')
                ? <h2 key={idx} className="text-2xl font-bold text-slate-900 dark:text-white pt-4">{paragraph.slice(3)}</h2>
                : <p key={idx}>{paragraph}</p>)}
            </div>
            <nav aria-labelledby="outros-artigos" className="mt-14">
              <h2 id="outros-artigos" className="text-2xl font-bold mb-4">{t('Outros artigos', 'Other articles', 'Otros artículos')}</h2>
              <ul className="space-y-3 text-lg" lang="pt-PT">
                {BLOG_ARTICLES.filter((item) => item.slug !== article.slug).map((item) => (
                  <li key={item.slug}><a href={`/blog/${item.slug}`} className="font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-800 dark:text-brand-300">{item.title}</a></li>
                ))}
              </ul>
            </nav>
            <div className="mt-14 rounded-2xl bg-brand-50 dark:bg-brand-900/30 border border-brand-100 dark:border-brand-800 p-8 text-center">
              <h2 className="text-2xl font-bold mb-2">{t('Responda às avaliações com a ajuda da IA', 'Reply to reviews with help from AI', 'Responda a las reseñas con ayuda de la IA')}</h2>
              <p className="text-slate-600 dark:text-slate-300 mb-6">{t('Grátis para sempre, sem cartão.', 'Free forever, no card.', 'Gratis para siempre, sin tarjeta.')}</p>
              <button type="button" onClick={() => onNavigate('register')} className="rounded-full bg-brand-600 hover:bg-brand-700 px-8 py-3 font-bold text-white">{t('Testar grátis', 'Try for free', 'Probar gratis')}</button>
            </div>
          </div>
        </article>
      ) : (
        <>
          <section className="py-16">
            <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-3 gap-8">
              {BLOG_ARTICLES.map((item) => (
                <a key={item.slug} href={`/blog/${item.slug}`} className="group bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
                  <img src={item.coverImage} alt="" className="w-full h-44 object-cover" loading="lazy" decoding="async" />
                  <div className="p-6">
                    <p className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-300 mb-2">{t(`${item.readTime} de leitura`, `${item.readTime} read`, `${item.readTime} de lectura`)}</p>
                    <h2 className="text-xl font-bold mb-2 group-hover:text-brand-600" lang="pt-PT">{item.title}</h2>
                    <p className="text-slate-600 dark:text-slate-300" lang="pt-PT">{item.description}</p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </>
      )}

    </div>
  );
};

export const blogArticles = BLOG_ARTICLES;
export const latestArticle = (): BlogArticle =>
  [...BLOG_ARTICLES].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
export default BlogPage;
