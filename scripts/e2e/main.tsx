// Área de cliente para os testes E2E (RJ-8.1). Ao contrário do ecrã do axe, aqui não há dados no browser:
// todos os pedidos a /api/ são respondidos pelo servidor falso do run_e2e.py, que guarda o estado entre pedidos.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../index.css';
import MainApp from '../../components/MainApp';
import App from '../../App';
import { LangProvider } from '../../utils/i18n';
import { SubscriptionProvider } from '../../hooks/useSubscription';
import { setAppLang } from '../../lib/ui-lang-store';
import { Toaster } from 'sonner';

setAppLang('pt');
// ?app=completa: a app inteira (App.tsx), com os ecrãs sem plano e o regresso do Stripe (fluxo do plano).
// Sem o parâmetro: só a área de cliente (MainApp), como no ecrã do axe.
const completa = new URLSearchParams(location.search).get('app') === 'completa';
createRoot(document.getElementById('root')!).render(
  completa ? <SubscriptionProvider><App /></SubscriptionProvider> :
  <LangProvider lang="pt"><SubscriptionProvider>
    <div className="min-h-screen bg-slate-50 text-slate-900 relative">
      <MainApp onLogout={() => {}} lang="pt" setLang={() => {}} theme="light" toggleTheme={() => {}} onNavigateToPrivacy={() => {}} />
      {/* Como no App.tsx: os avisos («A publicar em 30 segundos...», erros) aparecem aqui. */}
      <Toaster position="top-right" richColors closeButton />
    </div>
  </SubscriptionProvider></LangProvider>
);
