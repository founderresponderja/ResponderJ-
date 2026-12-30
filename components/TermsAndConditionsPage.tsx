import { PageHero, FOOTER_PAGE_BG } from './PublicChrome';
import { useT } from '../utils/i18n';
import React from 'react';
import { FileText, Scale } from 'lucide-react';

interface TermsAndConditionsPageProps {
  onBack: () => void;
}

const TermsAndConditionsPage: React.FC<TermsAndConditionsPageProps> = ({ onBack }) => {
  const t = useT();
  return (
    <div className={FOOTER_PAGE_BG}>
      <PageHero onBack={onBack} icon={FileText} titleLang="pt-PT" title="Termos e Condições" subtitle={t('Última atualização: 30 de dezembro de 2026 (versão 2026-12-30)', 'Last updated: 30 December 2026 (version 2026-12-30). This document is in Portuguese.', 'Última actualización: 30 de diciembre de 2026 (versión 2026-12-30). Este documento está en portugués.')} />

      <div className="max-w-4xl mx-auto px-4 py-8" lang="pt-PT">
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl p-6 md:p-12">
          <div className="bg-blue-50 border border-blue-200 dark:bg-brand-900/40 dark:border-brand-800 rounded-xl p-6 mb-8">
            <div className="flex items-center gap-3 mb-3">
              <Scale className="w-6 h-6 text-blue-600 dark:text-brand-300" />
              <h2 className="text-lg font-semibold text-blue-900 dark:text-white m-0">Identificação do prestador</h2>
            </div>
            <div className="text-blue-800 dark:text-brand-100 text-sm space-y-1">
              <p><strong>Entidade:</strong> Amplia Solutions Unipessoal, Lda.</p>
              <p><strong>Serviço:</strong> Responder Já (resposta a avaliações com inteligência artificial)</p>
              <p><strong>NIF:</strong> PT222428635 · <strong>Contacto:</strong> geral@responderja.pt</p>
            </div>
          </div>

          <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-p:text-slate-600 prose-li:text-slate-600 dark:prose-invert dark:prose-headings:text-white dark:prose-p:text-slate-300 dark:prose-li:text-slate-300">
            <h2>Termos e Condições de Utilização</h2>


            <h2>1. Objeto e aceitação</h2>
            <p>
              Estes Termos regulam o acesso e a utilização da plataforma Responder Já («Serviço»), disponibilizada pela Amplia Solutions Unipessoal, Lda. («Prestador»). Ao utilizar o Serviço, o Utilizador aceita estes Termos, a Política de Privacidade e a Política de Cookies.
            </p>

            <h2>2. Elegibilidade e conta</h2>
            <ul>
              <li>O Serviço destina-se a empresas e profissionais. O Utilizador deve ter capacidade jurídica para contratar.</li>
              <li>As credenciais de acesso são pessoais e intransmissíveis.</li>
              <li>O Utilizador deve comunicar de imediato qualquer uso indevido da conta.</li>
            </ul>

            <h2>3. Descrição do Serviço e uso de inteligência artificial</h2>
            <p>
              O Serviço usa inteligência artificial (modelos Gemini da Google) para preparar respostas a avaliações, textos para redes sociais e estatísticas sobre as avaliações.
            </p>
            <ul>
              <li>As respostas e os textos gerados por IA são propostas. Nenhuma resposta é publicada sem a aprovação do Utilizador, incluindo as preparadas pelas regras automáticas.</li>
              <li>O Utilizador revê, edita quando necessário e é responsável pelo conteúdo que aprova e publica.</li>
              <li>A IA pode cometer erros. O Utilizador não deve publicar compromissos (descontos, reembolsos, horários) que o negócio não tenha assumido.</li>
              <li>Os dados do Utilizador e das avaliações não são usados para treinar modelos de IA.</li>
              <li>A assistente Sofia é um sistema de IA. Para falar com a equipa, o Utilizador pode escrever para geral@responderja.pt.</li>
            </ul>

            <h2>4. Uso proibido das estatísticas e da análise de sentimento</h2>
            <p>
              As estatísticas, a análise de sentimento e os relatórios do Serviço servem para acompanhar a reputação do negócio. O Utilizador não os pode usar para avaliar o desempenho individual, aplicar sanções ou tomar decisões sobre trabalhadores identificados ou identificáveis nas avaliações.
            </p>

            <h2>5. Planos, preços, créditos e renovação</h2>
            <ul>
              <li>Os planos, preços e limites em vigor constam da página de preços. O prestador está isento de IVA ao abrigo do artigo 53.º do Código do IVA: o preço indicado é o preço final e não acresce IVA. Se o regime de IVA mudar, os clientes são avisados antes de qualquer alteração ao preço.</li>
              <li>Cada resposta aprovada gasta 1 crédito do plano. Gerar, refazer (até 3 versões por avaliação) e editar não gastam créditos, mas os textos gerados num mês para responder a avaliações, incluindo os refeitos e os da extensão, vão até 3 vezes as respostas do plano.</li>
              <li>O plano Gratuito não tem fim, inclui 15 respostas IA por mês e não pede cartão de crédito. Não inclui o Livro de Reclamações nem as redes sociais. Apagar a conta e criar outra com o mesmo email não renova as respostas do mês.</li>
              <li>A subscrição é mensal e renova-se automaticamente, sem fidelização. O cancelamento produz efeitos no fim do período pago.</li>
              <li>Em caso de falta de pagamento, o acesso pode ser suspenso até à regularização.</li>
            </ul>

            <h2>6. Obrigações do Utilizador</h2>
            <ul>
              <li>Utilizar o Serviço de forma lícita, diligente e de boa-fé.</li>
              <li>Não inserir conteúdo ilícito, difamatório, discriminatório ou que viole direitos de terceiros.</li>
              <li>Garantir base legal para o tratamento dos dados pessoais que carrega no Serviço, incluindo os das avaliações dos seus clientes.</li>
              <li>Não contornar limites técnicos, mecanismos de segurança ou políticas de utilização.</li>
              <li>Ao publicar avaliações de clientes nas redes sociais, usar só o primeiro nome e a inicial, salvo acordo do cliente, e confirmar que a avaliação é pública.</li>
              <li>Só enviar fotos e vídeos que pode usar, com autorização das pessoas que lá aparecem quando a lei a exija, e não enviar imagens de menores sem autorização de quem tem as responsabilidades parentais.</li>
            </ul>

            <h2>7. Proteção de dados e subcontratação</h2>
            <p>
              Para os dados pessoais que o Utilizador trata através do Serviço (por exemplo, nomes e textos das avaliações dos seus clientes), o Utilizador é o responsável pelo tratamento e o Prestador atua como subcontratante, nos termos do artigo 28.º do RGPD. O Prestador:
            </p>
            <ul>
              <li>trata esses dados só para prestar o Serviço e segundo as instruções do Utilizador;</li>
              <li>garante a confidencialidade das pessoas autorizadas a tratá-los;</li>
              <li>aplica as medidas de segurança descritas na Política de Privacidade;</li>
              <li>recorre apenas aos subcontratantes listados na Política de Privacidade e informa o Utilizador de alterações;</li>
              <li>apoia o Utilizador na resposta aos pedidos dos titulares e na notificação de violações de dados;</li>
              <li>apaga os dados quando a conta é apagada, salvo obrigação legal de conservação. As fotos e os vídeos do módulo Redes sociais são apagados automaticamente ao fim de 30 dias, mesmo que a conta seja apagada antes.</li>
            </ul>
            <p>O restante tratamento de dados está descrito na Política de Privacidade.</p>

            <h2>8. Propriedade intelectual</h2>
            <ul>
              <li>O software, a marca, o design e a documentação pertencem ao Prestador ou aos seus licenciantes.</li>
              <li>É concedida uma licença limitada, não exclusiva e não transmissível para usar o Serviço durante a subscrição ativa.</li>
              <li>Os textos aprovados pelo Utilizador pertencem-lhe.</li>
            </ul>

            <h2>9. Disponibilidade, manutenção e alterações</h2>
            <p>
              O Prestador faz esforços razoáveis para assegurar a disponibilidade e a segurança do Serviço, podendo realizar manutenções programadas e alterações técnicas justificadas. O suporte humano responde por email em 1 dia útil; os planos Profissional e Agência têm prioridade.
            </p>

            <h2>10. Suspensão e cessação</h2>
            <p>
              O Prestador pode suspender ou cessar o acesso em caso de incumprimento grave, risco de segurança, uso abusivo ou obrigação legal. O Utilizador pode cancelar a subscrição e apagar a conta a qualquer momento, na área Privacidade e dados.
            </p>

            <h2>11. Garantias e limitação de responsabilidade</h2>
            <ul>
              <li>O Serviço é prestado tal como está, sem garantia de disponibilidade contínua.</li>
              <li>Na medida permitida por lei, o Prestador não responde por danos indiretos, perda de negócio ou lucros cessantes.</li>
              <li>A responsabilidade total do Prestador limita-se ao montante pago pelo Utilizador nos 12 meses anteriores ao facto, salvo norma imperativa em contrário.</li>
            </ul>

            <h2>12. Lei aplicável e foro</h2>
            <p>
              Estes Termos regem-se pela lei portuguesa e pela legislação europeia aplicável. Em caso de litígio, é competente o foro legalmente aplicável em Portugal.
            </p>

            <h2>13. Livro de Reclamações e resolução alternativa de litígios</h2>
            <p>
              O Utilizador pode apresentar reclamação no <a href="https://www.livroreclamacoes.pt/" className="text-purple-700 dark:text-brand-300 underline" target="_blank" rel="noopener noreferrer">Livro de Reclamações Eletrónico</a>. Nos litígios de consumo, pode ainda recorrer a uma entidade de resolução alternativa de litígios; a lista está no <a href="https://www.consumidor.gov.pt/" className="text-purple-700 dark:text-brand-300 underline" target="_blank" rel="noopener noreferrer">Portal do Consumidor</a>.
            </p>

            <h2 id="identificacao" className="scroll-mt-28">14. Identificação do Prestador e contactos</h2>
            <ul>
              <li><strong>Denominação:</strong> Amplia Solutions Unipessoal, Lda.</li>
              <li><strong>NIF:</strong> PT222428635</li>
              <li><strong>Morada:</strong> Impasse da Sagrada Família, n.º 10, R/C Esq., 2735-374 Agualva-Cacém, Portugal</li>
              <li><strong>Suporte:</strong> geral@responderja.pt</li>
              <li><strong>Assuntos legais:</strong> legal@ampliasolutions.pt</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TermsAndConditionsPage;
