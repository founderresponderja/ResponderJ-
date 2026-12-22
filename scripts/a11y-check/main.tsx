// Ecrã de teste da área de cliente com dados fictícios, só para a verificação de acessibilidade (scripts/a11y-check/README.md).
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import MainApp from '../../components/MainApp';
import App from '../../App';
import { LangProvider } from '../../utils/i18n';
import { SubscriptionProvider } from '../../hooks/useSubscription';
import { setAppLang } from '../../lib/ui-lang-store';

const now = new Date().toISOString();
const review = (id: number, rating: number, text: string, extra: any = {}) => ({ id, platform: 'google', external_id: 'g' + id, author_name: 'Rui Matos', rating, review_text: text, language: 'pt', sentiment: rating >= 4 ? 'positive' : 'negative', keywords: [], review_date: now, external_response_text: null, external_response_at: null, created_at: now, response_id: null, response_text: null, is_published: null, published_at: null, approval_status: null, attempts_count: 0, response_tone: null, response_language: null, establishment_id: 1, establishment_name: 'O Pátio', ...extra });
// Reclamação do livro eletrónico já respondida, à espera de ser marcada na plataforma (mostra «Falta 1 passo»).
const complaint = { id: 7, establishmentId: 1, source: 'livro_reclamacoes', kind: 'reclamacao', status: 'respondida', legalDeadline: true, originVerified: true, fromEmail: 'nao-responder@livroreclamacoes.pt', subject: 'Nova reclamação', reference: 'ROR00000000099999901', receivedAt: now, dueAt: now, businessDaysLeft: 10, responseText: 'Lamentamos a espera.', respondedAt: now, replySentAt: now, platformMarkedAt: null, consumerName: 'Maria Teste', consumerEmail: 'maria@example.com', consumerAddress: null, complaintDate: now, extracted: true, extractedAt: now, replyChannel: 'email', replyTo: 'maria@example.com', body: 'O atendimento demorou muito.', preview: 'O atendimento demorou muito.', businessName: 'O Pátio' };
// Domingo da semana do dia 15 deste mês: a coluna mais à direita do calendário (largura no telemóvel).
const domingo = (() => { const d = new Date(); d.setUTCDate(15); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(15 + ((7 - d.getUTCDay()) % 7)); return d.toISOString(); })();
const agenda = [{ id: 31, platform: 'instagram', text: 'Menu de Natal no Pátio.', imageUrl: null, scheduledFor: now, status: 'agendado' }, { id: 32, platform: 'facebook', text: 'Reservas abertas.', imageUrl: null, scheduledFor: domingo, status: 'publicado' }];
// Comentário do Instagram na caixa única (RJ-16.2).
const comentario = review(4, 0, 'Têm opções sem glúten?', { kind: 'comentario', platform: 'instagram', rating: null, author_name: 'cliente_teste', post_context: { id: 'p1', text: 'Menu de Natal', permalink: 'https://www.instagram.com/p/exemplo/', date: now } });
const caixa: any[] = [review(1, 5, 'Comida excelente e serviço muito simpático.'), review(2, 2, 'Demorou muito.', { response_id: 9, response_text: 'Lamentamos a espera.', approval_status: 'pending' }), review(3, 4, 'Muito bom, voltaremos.', { response_id: 11, response_text: 'Obrigado, volte sempre!', approval_status: 'approved', is_published: true, published_at: now }), comentario, review(5, 0, 'Recomendo.', { platform: 'facebook', rating: null })];
// Resposta fixa, ou função (endereço, pedido) quando o pedido muda os dados.
const FIX: Array<[RegExp, any]> = [
  [/\/api\/account\/preferences/, { emailNotifications: true }],
  [/\/api\/inbox/, () => ({ items: caixa.map((r) => ({ ...r })), page: 1, pageSize: 20, total: caixa.length })],
  [/\/api\/platforms\/status/, { platforms: [{ platform: 'google', connected: true, lastSyncAt: now }], connections: [] }],
  // Reclamações: endereço de reencaminhamento já ligado e uma reclamação do livro eletrónico (dados fictícios).
  [/\/api\/complaints\/address/, { establishmentId: 1, address: 'reclamacoes-abc123@suporte.responderja.pt', ownerEmail: 'ana@exemplo.pt', forwardCode: 'abc123', lastInboundAt: now, testSentAt: now, testReceivedAt: now, state: 'ligado' }],
  [/\/api\/complaints\/\d+\/delivery/, { lastEvent: null }],
  [/\/api\/complaints\/\d+$/, complaint],
  [/\/api\/complaints(\?|$)/, { items: [complaint], total: 1 }],
  [/\/api\/business-profile/, { id: 1, name: 'O Pátio', businessType: 'restaurant', city: 'Lisboa' }],
  [/\/api\/establishments/, [{ id: 1, name: 'O Pátio' }]],
  [/\/api\/social\/profile/, { establishmentId: null, base: {}, own: null, business: {}, effective: {}, sources: {} }],
  // Calendário do Social (#191): uma publicação por fazer e outra já publicada, hoje. Cancelada, sai da lista.
  [/\/api\/social\/schedule\?/, () => ({ items: agenda.filter((a) => a.status !== 'cancelado') })],
  [/\/api\/social\/schedule\/\d+$/, (url: string, init?: any) => { const a = agenda.find((x) => url.endsWith(`/${x.id}`))!; a.status = JSON.parse(init.body).action; return a; }],
  [/\/api\/social\/history/, [{ id: 5, idea: 'Menu de Natal', tone: 'warm', language: 'pt-PT', createdAt: now, drafts: [
    { platform: 'instagram', label: 'Instagram', content: 'Menu de Natal no Pátio.', imagePrompt: 'mesa de Natal', aspectRatio: '1:1' },
    { platform: 'facebook', label: 'Facebook', content: 'O Pátio tem menu de Natal.', imagePrompt: 'mesa de Natal', aspectRatio: '1:1' },
    { platform: 'twitter', label: 'X', content: 'Menu de Natal.', imagePrompt: 'mesa de Natal', aspectRatio: '16:9' }] }]],
  [/\/api\/extension\/keys/, (_u: string, init?: any) => (init?.method === 'POST' ? { id: 2, key: 'rjx_' + 'A'.repeat(32), label: 'Chrome' } : { items: [{ id: 1, label: 'Chrome', lastFour: 'a1b2', createdAt: now, lastUsedAt: null }] })],
  [/\/api\/responses\/9\/accept/, () => { caixa[1].approval_status = 'approved'; return { ok: true }; }],
  [/\/api\/social\/usage/, { used: 3, limit: 50 }],
  [/\/api\/ai-visibility/, { settings: null, suggestions: ['Qual é o melhor restaurante em Lisboa?'], runs: [] }],
  [/\/api\/analytics/, { totalReviews: 2, averageRating: 3.5, responseRate: 50, ratingDistribution: [], trend: [], platforms: [] }],
  [/\/api\/billing\/me/, { role: 'customer', planId: 'pro', status: 'active', isTrialing: false, trialEndsAt: null, creditsRemaining: 120, creditsTotal: 150, creditsUsedThisPeriod: 30, currentPeriodStart: now, currentPeriodEnd: now, platformsConnected: 1, platformsLimit: 3, stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1', capabilities: { hasAnalytics: true, hasAdvancedAnalytics: true, hasAgentTraining: true, hasAutoResponse: true, hasClientManagement: false, hasWhiteLabel: false } }],
  [/\/api\/subscription|\/api\/billing/, { active: true, status: 'active', planId: 'pro' }],
  [/\/api\/user|\/api\/auth|\/api\/me/, { id: 1, email: 'ana@exemplo.pt', firstName: 'Ana', subscriptionPlan: 'pro', credits: 100, role: 'customer' }],
];
// ?plano=agency: plano Agência, com um nome de negócio comprido (largura no telemóvel) e a equipa.
const AGENCIA: typeof FIX = [
  [/\/api\/billing\/me/, { role: 'customer', planId: 'agency', status: 'active', isTrialing: false, trialEndsAt: null, creditsRemaining: 415, creditsTotal: 500, creditsUsedThisPeriod: 85, currentPeriodStart: now, currentPeriodEnd: now, platformsConnected: 1, platformsLimit: -1, stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1', capabilities: { hasClientManagement: true } }],
  [/\/api\/user|\/api\/auth|\/api\/me/, { id: 1, email: 'ana@exemplo.pt', firstName: 'Ana', subscriptionPlan: 'agency', credits: 415, role: 'agency_owner', isAgencyOwner: true }],
  [/\/api\/agency\/clients/, [{ id: 1, name: 'O Pátio', type: 'restaurant', brandTone: 'warm', connectedPlatforms: ['google'] }, { id: 2, name: 'Clínica Dentária do Jardim Botânico de Exemplo', type: 'clinic', connectedPlatforms: [] }]],
  [/\/api\/agency\/overview/, { clients: [{ clientId: 1, clientName: 'O Pátio', pendingReviews: 2, averageRating: 4.5, responsesThisWeek: 3, connectedPlatforms: ['google'] }, { clientId: 2, clientName: 'Clínica Dentária do Jardim Botânico de Exemplo', pendingReviews: 0, averageRating: 0, responsesThisWeek: 0, connectedPlatforms: [] }] }],
  [/\/api\/agency\/members/, [{ id: '1', userId: '2', role: 'member', status: 'active', joinedAt: now, user: { id: '2', firstName: 'Rui', lastName: 'Matos', email: 'rui@exemplo.pt' }, canEdit: true }, { id: 'invite-3', role: 'member', status: 'pending', joinedAt: now, email: 'convidada@exemplo.pt', user: null }]],
  [/\/api\/agency\/delegations/, []],
];
if (new URLSearchParams(location.search).get('plano') === 'agency') FIX.unshift(...AGENCIA);
const estadoSemPlano = new URLSearchParams(location.search).get('estado');
const realFetch = window.fetch.bind(window);
(window as any).__unmocked = [];
window.fetch = async (input: any, init?: any) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.includes('/api/')) return realFetch(input, init);
  // ?estado=expired|canceled|erro: site sem plano ativo (faixa, janela de plano por renovar, ecrã de erro; #170, #173).
  if (estadoSemPlano && /\/api\/billing\/me/.test(url)) {
    if (estadoSemPlano === 'erro') return new Response('{}', { status: 500 });
    return new Response(JSON.stringify({ role: 'customer', planId: 'starter', status: estadoSemPlano, isTrialing: false, creditsRemaining: 0, creditsTotal: 50, creditsUsedThisPeriod: 50, capabilities: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  const hit = FIX.find(([re]) => re.test(url));
  if (!hit) (window as any).__unmocked.push(url);
  return new Response(JSON.stringify(!hit ? [] : typeof hit[1] === 'function' ? hit[1](url, init) : hit[1]), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const lang = (new URLSearchParams(location.search).get('lang') as any) || 'pt';
// Como o App.tsx: <html lang> segue a língua escolhida (o leitor de ecrã lê com a voz certa).
setAppLang(lang);
createRoot(document.getElementById('root')!).render(
  estadoSemPlano
    ? <SubscriptionProvider><App /></SubscriptionProvider>
    : <LangProvider lang={lang}><SubscriptionProvider>
        {/* O mesmo invólucro do App.tsx (linha «theme === 'dark' ?»): no modo escuro o run_axe.py troca as cores dele. */}
        <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 relative">
          <MainApp onLogout={() => {}} lang={lang} setLang={() => {}} theme="light" toggleTheme={() => {}} onNavigateToPrivacy={() => {}} />
        </div>
      </SubscriptionProvider></LangProvider>
);
