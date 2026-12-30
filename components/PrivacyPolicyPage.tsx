import { PageHero, FOOTER_PAGE_BG } from './PublicChrome';
import { useT } from '../utils/i18n';
import React from 'react';
import { ShieldCheck, UserCheck, Scale } from 'lucide-react';

interface PrivacyPolicyPageProps {
  onBack: () => void;
}

const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({ onBack }) => {
  const t = useT();
  return (
    <div className={FOOTER_PAGE_BG}>
      <PageHero onBack={onBack} icon={ShieldCheck} titleLang="pt-PT" title="Política de Privacidade" subtitle={t('Última atualização: 30 de dezembro de 2026 (versão 2026-12-30)', 'Last updated: 30 December 2026 (version 2026-12-30). This document is in Portuguese.', 'Última actualización: 30 de diciembre de 2026 (versión 2026-12-30). Este documento está en portugués.')} />

      <div className="max-w-4xl mx-auto px-4 py-8" lang="pt-PT">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl p-6 md:p-12">
          <div className="bg-blue-50 border border-blue-200 dark:bg-brand-900/40 dark:border-brand-800 rounded-xl p-6 mb-8">
            <div className="flex items-center gap-3 mb-3">
              <UserCheck className="w-6 h-6 text-blue-600 dark:text-brand-300" />
              <h2 className="text-lg font-semibold text-blue-900 dark:text-white m-0">Compromisso de conformidade</h2>
            </div>
            <p className="text-blue-800 dark:text-brand-100 mb-0 leading-relaxed">
              A Amplia Solutions Unipessoal, Lda. trata os dados pessoais de forma lícita, leal, transparente e segura, nos termos do RGPD e da legislação aplicável.
            </p>
          </div>

          <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-p:text-slate-600 prose-li:text-slate-600 dark:prose-invert dark:prose-headings:text-white dark:prose-p:text-slate-300 dark:prose-li:text-slate-300">
            <h2>Política de Privacidade — Responder Já</h2>


            <h2>1. Responsável pelo tratamento</h2>
            <ul>
              <li><strong>Entidade:</strong> Amplia Solutions Unipessoal, Lda.</li>
              <li><strong>Contacto para proteção de dados:</strong> dpo@ampliasolutions.pt</li>
              <li><strong>Morada:</strong> Impasse da Sagrada Família, n.º 10, R/C Esq., 2735-374 Agualva-Cacém, Portugal</li>
              <li><strong>NIF:</strong> PT222428635</li>
            </ul>
            <p>
              Para os dados das contas, da faturação e do site, somos responsáveis pelo tratamento. Para os dados que os nossos clientes tratam através do Serviço (por exemplo, nomes e textos das avaliações dos clientes deles), somos subcontratantes e seguimos as instruções de cada cliente, nos termos do artigo 28.º do RGPD e dos Termos e Condições.
            </p>

            <h2>2. Âmbito e legislação aplicável</h2>
            <p>Esta Política aplica-se ao tratamento de dados pessoais no site responderja.pt, na plataforma Responder Já, nas apps para telemóvel e na extensão Responder Já para o Google Chrome.</p>
            <ul>
              <li>Regulamento (UE) 2016/679 (RGPD).</li>
              <li>Lei n.º 58/2019 (execução do RGPD em Portugal).</li>
              <li>Lei n.º 41/2004 (privacidade nas comunicações eletrónicas e cookies).</li>
              <li>Regulamento (UE) 2024/1689 (Regulamento da Inteligência Artificial), na parte da transparência.</li>
            </ul>

            <h2>3. Categorias de dados pessoais</h2>
            <ul>
              <li><strong>Conta e autenticação:</strong> nome, email, identificadores técnicos e estado da conta.</li>
              <li><strong>Dados de utilização:</strong> registos técnicos, endereços IP, dados do dispositivo e do navegador, eventos de segurança.</li>
              <li><strong>Avaliações e respostas:</strong> nome do autor, classificação, texto e data das avaliações importadas ou coladas, e as respostas preparadas e aprovadas.</li>
              <li><strong>Perfil do negócio:</strong> nome, tom de voz, orientações para as respostas, contactos e hashtags indicados pelo cliente.</li>
              <li><strong>Faturação:</strong> identificadores de cliente e dados das transações, tratados pelo prestador de pagamentos.</li>
              <li><strong>Telemóvel:</strong> identificador para notificações, se o cliente as ligar na app.</li>
              <li><strong>Fotos e vídeos:</strong> os ficheiros que o cliente envia no módulo Redes sociais e os vídeos criados por IA a pedido dele. Podem mostrar pessoas, sítios ou outros dados que o cliente escolha incluir.</li>
              <li><strong>Extensão para o Chrome:</strong> o texto que o cliente seleciona ou cola para pedir uma resposta (pode incluir o nome de quem escreveu a avaliação, se estiver no texto), a plataforma da avaliação, o negócio escolhido e a chave de ligação à conta.</li>
            </ul>

            <h2>4. Finalidades e bases legais</h2>
            <ul>
              <li><strong>Execução do contrato</strong> (art. 6.º, n.º 1, al. b) do RGPD): criar e gerir a conta, prestar o Serviço, suporte e faturação.</li>
              <li><strong>Obrigações legais</strong> (al. c)): obrigações fiscais e contabilísticas e cooperação com autoridades.</li>
              <li><strong>Interesse legítimo</strong> (al. f)): segurança, prevenção de fraude e estabilidade técnica.</li>
              <li><strong>Consentimento</strong> (al. a)): cookies não essenciais e comunicações promocionais.</li>
            </ul>

            <h2>5. Inteligência artificial</h2>
            <ul>
              <li>Os textos das avaliações, o perfil do negócio, as perguntas à assistente Sofia e as fotos e vídeos enviados no módulo Redes sociais são enviados aos modelos Gemini da Google (Google Cloud) para preparar respostas, textos para redes sociais e estatísticas. Nas fotos e vídeos, a IA descreve o que vê (e, nos vídeos, o que ouve) para escrever o texto do post.</li>
              <li>Os vídeos criados por IA são feitos pelo modelo Veo da Google, a partir da ideia, do texto do post (que pode descrever o que a IA viu nas fotos) e da indicação do que o vídeo deve mostrar. O Veo não recebe as fotos nem os vídeos enviados pelo cliente. Corre na região dos Estados Unidos (us-central1), por isso esses textos são tratados lá. O vídeo pronto fica guardado na União Europeia (Frankfurt).</li>
              <li>A Google trata estes dados como nosso subcontratante e não os usa para treinar os seus modelos. Nós também não os usamos para treinar modelos de IA.</li>
              <li>As respostas preparadas por IA só são publicadas depois de aprovadas por uma pessoa do negócio cliente.</li>
              <li>A Sofia identifica-se como assistente de IA na primeira mensagem.</li>
              <li>O texto enviado pela extensão é tratado da mesma forma: segue para os modelos Gemini da Google, na União Europeia, só para preparar as respostas pedidas.</li>
            </ul>

            <h2>6. Prazos de conservação</h2>
            <ul>
              <li><strong>Conta, avaliações e respostas:</strong> enquanto a conta existir. Ao apagar a conta, são apagados de imediato, salvo o que a lei obriga a guardar.</li>
              <li><strong>Contas gratuitas apagadas a meio do mês:</strong> até ao dia em que as respostas renovavam, 30 dias no máximo. Guardamos só esse dia, o número de respostas que restam (a contar com os textos já gerados) e uma impressão digital do email, que não permite recuperá-lo. Serve para uma conta nova com o mesmo email continuar esse mês, em vez de recomeçar (interesse legítimo em prevenir abusos).</li>
              <li><strong>Contas gratuitas sem acesso há 12 meses:</strong> apagadas, com aviso por email 30 dias antes.</li>
              <li><strong>Imagens criadas no módulo Redes sociais:</strong> 12 meses. <strong>Testes de Visibilidade na IA:</strong> 24 meses.</li>
              <li><strong>Fotos e vídeos enviados e vídeos criados por IA no módulo Redes sociais:</strong> 30 dias. São apagados automaticamente pelo armazenamento ao fim desse prazo, também quando a conta é apagada antes disso (até lá, deixam de estar acessíveis pela conta e pelo Serviço).</li>
              <li><strong>Textos criados no módulo Redes sociais:</strong> enquanto a conta existir, incluindo a descrição das fotos e vídeos feita pela IA e o nome dos ficheiros enviados.</li>
              <li><strong>Erros técnicos:</strong> 90 dias. <strong>Registo de emails enviados:</strong> 12 meses. <strong>Registo de ações de administração:</strong> 24 meses.</li>
              <li><strong>Faturação:</strong> 10 anos, por obrigação fiscal.</li>
              <li><strong>Marketing:</strong> até à retirada do consentimento.</li>
              <li><strong>Extensão para o Chrome:</strong> o texto da avaliação e as respostas preparadas a partir da extensão não são guardados na nossa base de dados. No navegador do cliente ficam, só em memória, o texto da última avaliação e as respostas, até ser feito outro pedido, até desligar a chave na própria extensão ou até fechar o Chrome. Com o menu do botão direito, o texto selecionado e o endereço da página ficam também em memória até a extensão os usar ou até fechar o Chrome. A chave e o negócio escolhido ficam no navegador até desligar a chave na própria extensão. No servidor guardamos uma impressão digital da chave (que não permite recuperá-la), os seus 4 últimos caracteres, o nome dado à chave e as datas de criação, de último uso e de desativação, enquanto a conta existir.</li>
            </ul>

            <h2>7. Subcontratantes</h2>
            <p>Recorremos a estes prestadores, com contratos que incluem cláusulas de proteção de dados:</p>
            <ul>
              <li><strong>Google Cloud (Google Ireland Limited):</strong> inteligência artificial (Gemini), na União Europeia; a criação de imagens usa a região global da Google e a criação de vídeos (Veo) a região dos Estados Unidos. Armazenamento das fotos e vídeos do módulo Redes sociais em Frankfurt (Alemanha).</li>
              <li><strong>Vercel Inc.:</strong> alojamento do site e do servidor. O servidor corre em Dublin (Irlanda); as páginas públicas passam pela rede de distribuição global da Vercel. Empresa sediada nos Estados Unidos.</li>
              <li><strong>Neon:</strong> base de dados (centro de dados em Londres, Reino Unido).</li>
              <li><strong>Clerk Inc.:</strong> autenticação e gestão de sessões (Estados Unidos).</li>
              <li><strong>Stripe Payments Europe Ltd.:</strong> pagamentos e faturação (Irlanda).</li>
              <li><strong>Resend:</strong> envio de emails (Estados Unidos).</li>
              <li><strong>Expo (650 Industries Inc.):</strong> notificações nas apps para telemóvel (Estados Unidos), só se o cliente as ligar. A entrega ao aparelho é feita pela Google (Firebase Cloud Messaging, no Android) e pela Apple (no iPhone). Recebem o identificador do aparelho e o texto da notificação, que pode ter o nome de quem escreveu a avaliação.</li>
              <li><strong>Unsplash Inc.:</strong> imagens do blog e da assistente Sofia, servidas pelos servidores da Unsplash (Estados Unidos). Ao ver essas imagens, o seu navegador envia à Unsplash o endereço IP e dados técnicos do pedido; o Responder Já não lhe envia mais nenhum dado.</li>
            </ul>
            <p>As ligações à Google (Perfil da Empresa no Google) e à Meta (Facebook) só são feitas quando o cliente as autoriza, para ler avaliações e publicar as respostas aprovadas.</p>

            <h2>8. Transferências internacionais</h2>
            <p>
              Quando os dados saem do Espaço Económico Europeu, aplicamos garantias adequadas: decisões de adequação da Comissão Europeia (incluindo o Reino Unido e o Quadro de Privacidade de Dados UE-EUA, quando o prestador o subscreve) ou cláusulas contratuais-tipo.
            </p>

            <h2>9. Segurança da informação</h2>
            <p>
              Aplicamos medidas proporcionais ao risco: acesso restrito, cifragem dos tokens de acesso às plataformas (AES-256), comunicações cifradas, cópias de segurança automáticas, registo das ações de administração e procedimento de resposta a incidentes, com notificação à CNPD em 72 horas quando aplicável.
            </p>

            <h2>10. Direitos dos titulares</h2>
            <p>Nos termos do RGPD, pode exercer os direitos de:</p>
            <ul>
              <li>acesso, retificação, apagamento e limitação;</li>
              <li>portabilidade dos dados (exportação na área Privacidade e dados);</li>
              <li>oposição a tratamentos baseados em interesse legítimo;</li>
              <li>retirada do consentimento, sem afetar o tratamento anterior.</li>
            </ul>
            <p>
              Pedidos: <strong>dpo@ampliasolutions.pt</strong>. Quem deixou uma avaliação a um dos nossos clientes deve dirigir-se primeiro a esse negócio; ajudamos o cliente a responder.
            </p>

            <h2>11. Cookies</h2>
            <p>
              Usamos cookies estritamente necessários ao funcionamento do Serviço e, com consentimento, cookies de análise e de funcionalidade. Os detalhes e as escolhas estão na Gestão de Cookies.
            </p>

            <h2>12. Menores</h2>
            <p>
              O Serviço destina-se a empresas e profissionais e não a menores. Se soubermos que tratámos dados de um menor sem base legal, apagamo-los.
            </p>

            <h2>13. Reclamações</h2>
            <p>
              Pode apresentar reclamação à Comissão Nacional de Proteção de Dados: <a href="https://www.cnpd.pt/" className="text-purple-700 dark:text-brand-300 underline" target="_blank" rel="noopener noreferrer">www.cnpd.pt</a>.
            </p>

            <h2>14. Extensão para o Google Chrome</h2>
            <p>A extensão serve para uma única coisa: preparar respostas a avaliações na página onde o cliente as está a ler.</p>
            <ul>
              <li><strong>Quando lê a página:</strong> só quando o cliente abre a extensão (no ícone, no menu do botão direito ou com o atalho de teclado). Nesse momento lê o texto selecionado e o endereço do separador. O endereço serve para reconhecer a plataforma da avaliação e não sai do navegador. Se o cliente carregar em «Inserir na página», a extensão procura nesse momento a caixa de resposta, vendo que caixas de texto existem e se estão vazias; essa informação não é guardada nem enviada.</li>
              <li><strong>O que envia:</strong> quando o cliente pede uma resposta, o texto da avaliação, a plataforma, o negócio escolhido, a chave e a versão da extensão. Ao ligar a extensão e sempre que a abre, só a chave e a versão da extensão, para mostrar os créditos e os negócios da conta e avisar quando falta uma atualização de segurança. Tudo por ligação cifrada e só para o Responder Já.</li>
              <li><strong>O que não faz:</strong> não regista as páginas visitadas, não lê páginas em segundo plano e não publica respostas. O cliente copia a resposta, ou manda inseri-la na caixa de texto da página, e é ele que a publica.</li>
              <li><strong>Para que não usamos os dados:</strong> não os vendemos, não os usamos para publicidade nem para avaliar crédito, e não os passamos a terceiros além dos subcontratantes necessários para preparar a resposta (secção 7).</li>
              <li><strong>Como desligar:</strong> «Desligar esta chave», na extensão, apaga deste navegador a chave, o negócio escolhido e a última geração, mas a chave continua válida na conta. Desligar a chave na área de cliente torna-a inválida, mas não apaga o que está no navegador. Para as duas coisas, é preciso fazer ambas. Remover a extensão do Chrome também apaga o que ela guardou no navegador.</li>
            </ul>
            <p>A utilização dos dados recebidos através da extensão cumpre a Política de Dados do Utilizador da Chrome Web Store, incluindo os requisitos de Utilização Limitada (Limited Use).</p>

            <h2>15. Alterações a esta Política</h2>
            <p>
              Esta Política pode ser atualizada por motivos legais ou operacionais. A versão em vigor está sempre nesta página, com a data da última atualização. Alterações relevantes são comunicadas e pedimos nova aceitação ao entrar na plataforma pelo site.
            </p>
          </div>

          <div className="mt-12 bg-blue-50 border border-blue-200 dark:bg-brand-900/40 dark:border-brand-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <Scale className="w-6 h-6 text-blue-600 dark:text-brand-300" />
              <h3 className="text-lg font-semibold text-blue-900 dark:text-white m-0">Base legal de referência</h3>
            </div>
            <p className="text-blue-800 dark:text-brand-100 mb-0 text-sm">
              Regulamento (UE) 2016/679 (RGPD), Lei n.º 58/2019, Lei n.º 41/2004 e Decreto-Lei n.º 7/2004 (comércio eletrónico).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicyPage;
