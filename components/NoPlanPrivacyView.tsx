// RJ-11.5 (maqueta aprovada pelo Luís a 15/12/2026): sem plano ativo nem teste, o site mostrava só
// «Escolha o seu plano» e não deixava apagar a conta nem descarregar os dados (RGPD, artigos 17.º e 20.º).
// Este ecrã abre o mesmo «Privacidade e dados» da área de cliente, com «Voltar aos planos».
// O servidor só pede sessão iniciada (server/routes/account.ts: requireAuth).
import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { PageHero, FOOTER_PAGE_BG } from './PublicChrome';
import PrivacyDataPage from './PrivacyDataPage';
import { useT } from '../utils/i18n';

const NoPlanPrivacyView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const t = useT();
  return (
    <div className={FOOTER_PAGE_BG}>
      <PageHero onBack={onBack} backLabel={t('Voltar aos planos', 'Back to plans', 'Volver a los planes')} icon={ShieldCheck} width="max-w-3xl" title={t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')} />
      <main className="max-w-3xl mx-auto px-4 py-8">
        <PrivacyDataPage hideTitle />
      </main>
    </div>
  );
};

export default NoPlanPrivacyView;
