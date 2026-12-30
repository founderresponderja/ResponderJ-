import { PageHero, FOOTER_PAGE_BG } from './PublicChrome';
// RJ-11.5 (maqueta aprovada pelo Luís a 15/12/2026): página pública /apagar-conta.
// A Google Play pede um endereço na web que explique como pedir a exclusão da conta sem reinstalar a app.
// Os 4 avisos são iguais aos da área Privacidade e dados (PrivacyDataPage) e da app (Definições):
// tests/apagar-conta-publica.test.ts compara-os. Os nomes dos botões têm de ser os que aparecem na app e no site.
import React from 'react';
import { Trash2 } from 'lucide-react';
import { useT } from '../utils/i18n';

const DeleteAccountInfoPage: React.FC<{ onBack: () => void; onLogin: () => void }> = ({ onBack, onLogin }) => {
  const t = useT();
  const destaque = 'text-brand-700 dark:text-brand-300';
  // O mesmo assunto no texto e no link do email, na língua da página.
  const assunto = t('Apagar conta', 'Delete account', 'Eliminar cuenta');
  return (
    <div className={FOOTER_PAGE_BG}>
      <PageHero onBack={onBack} icon={Trash2} width="max-w-3xl" title={t('Apagar a conta', 'Delete your account', 'Eliminar la cuenta')} subtitle={t('Como apagar a sua conta do Responder Já e os dados associados', 'How to delete your Responder Já account and the related data', 'Cómo eliminar su cuenta de Responder Já y los datos asociados')} />

      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 md:p-10 space-y-6 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold mb-2">{t('Na app', 'In the app', 'En la app')}</h2>
            <ol className="list-decimal pl-5 space-y-1">
              <li>{t('Abra a app Responder Já e toque em', 'Open the Responder Já app and tap', 'Abra la app Responder Já y toque en')} <span className={destaque}>{t('Definições', 'Settings', 'Ajustes')}</span>.</li>
              <li>{t('Toque em', 'Tap', 'Toque en')} <span className={destaque}>{t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')}</span>.</li>
              <li>{t('Escreva o email da conta para confirmar e toque em', 'Type the account email to confirm and tap', 'Escriba el email de la cuenta para confirmar y toque en')} <span className={destaque}>{t('Apagar a conta', 'Delete account', 'Eliminar la cuenta')}</span>.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('No site', 'On the website', 'En la web')}</h2>
            <ol className="list-decimal pl-5 space-y-1">
              <li>{t('Entre em responderja.pt com a sua conta.', 'Sign in at responderja.pt with your account.', 'Entre en responderja.pt con su cuenta.')}</li>
              <li>{t('No menu, abra', 'In the menu, open', 'En el menú, abra')} <span className={destaque}>{t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')}</span>.</li>
              <li>{t('Em', 'Under', 'En')} <span className={destaque}>{t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')}</span>{t(', escreva o email da conta e carregue em', ', type the account email and click', ', escriba el email de la cuenta y pulse')} <span className={destaque}>{t('Apagar definitivamente', 'Delete permanently', 'Eliminar definitivamente')}</span>.</li>
            </ol>
            <button type="button" onClick={onLogin} className="mt-4 inline-flex items-center justify-center min-h-12 px-5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold">
              {t('Entrar no Responder Já', 'Sign in to Responder Já', 'Entrar en Responder Já')}
            </button>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('Se já não consegue entrar', 'If you can no longer sign in', 'Si ya no puede entrar')}</h2>
            <p>
              {t('Escreva para', 'Write to', 'Escriba a')} <a href={`mailto:dpo@ampliasolutions.pt?subject=${encodeURIComponent(assunto)}`} className="text-brand-700 dark:text-brand-300 underline">dpo@ampliasolutions.pt</a>{' '}
              {t(
                `a partir do email da conta, com o assunto «${assunto}». Respondemos no prazo de um mês, conforme o RGPD.`,
                `from the account email, with the subject "${assunto}". We reply within one month, in line with the GDPR.`,
                `desde el email de la cuenta, con el asunto «${assunto}». Respondemos en el plazo de un mes, conforme al RGPD.`,
              )}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-2">{t('O que acontece', 'What happens', 'Qué ocurre')}</h2>
            <p>{t(
              'A conta e todos os dados associados são apagados de imediato e não é possível desfazer, salvo o que a lei obriga a guardar e o indicado abaixo.',
              'The account and all related data are deleted immediately and this cannot be undone, except what the law requires us to keep and what is listed below.',
              'La cuenta y todos los datos asociados se eliminan de inmediato y no se puede deshacer, salvo lo que la ley obliga a conservar y lo indicado abajo.',
            )}</p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>{t('A subscrição é cancelada de imediato, sem mais cobranças. As faturas já emitidas ficam com o Stripe, que é obrigado por lei a guardá-las.', 'The subscription is cancelled immediately, with no further charges. Invoices already issued stay with Stripe, which is required by law to keep them.', 'La suscripción se cancela de inmediato, sin más cobros. Las facturas ya emitidas quedan en Stripe, que está obligado por ley a guardarlas.')}</li>
              <li>{t('As respostas já publicadas no Google ou no Facebook continuam lá; pode apagá-las antes, na Caixa de entrada.', 'Replies already published on Google or Facebook stay there; you can delete them first, in the Inbox.', 'Las respuestas ya publicadas en Google o Facebook siguen allí; puede borrarlas antes, en la Bandeja de entrada.')}</li>
              <li>{t('Se for dono de uma agência, a agência e o acesso dos membros da equipa também são apagados.', 'If you own an agency, the agency and the team members’ access are deleted too.', 'Si es propietario de una agencia, la agencia y el acceso de los miembros del equipo también se eliminan.')}</li>
              <li>{t('As fotos e os vídeos das Redes sociais, enviados ou criados com IA, deixam de estar acessíveis pela conta e são apagados automaticamente ao fim de 30 dias, contados desde que foram enviados ou criados.', 'Social media photos and videos, uploaded or created with AI, stop being accessible through the account and are deleted automatically after 30 days, counted from when they were uploaded or created.', 'Las fotos y los vídeos de Redes sociales, enviados o creados con IA, dejan de estar accesibles desde la cuenta y se eliminan automáticamente al cabo de 30 días, contados desde que se enviaron o crearon.')}</li>
              <li>{t('No plano Gratuito, o mês não recomeça: até ao dia em que as respostas renovavam (30 dias no máximo), uma conta nova com o mesmo email continua o mês da anterior, com as respostas e os textos já usados. Para isso guardamos só esse dia, as respostas que restam e uma impressão digital do email, que não permite recuperá-lo.', 'On the Free plan, the month does not start over: until the day your replies were due to renew (30 days at most), a new account with the same email continues the previous one’s month, with the replies and texts already used. For this we keep only that day, the replies left and a fingerprint of the email, which cannot be turned back into it.', 'En el plan Gratuito, el mes no vuelve a empezar: hasta el día en que se renovaban las respuestas (30 días como máximo), una cuenta nueva con el mismo email continúa el mes de la anterior, con las respuestas y los textos ya usados. Para ello guardamos solo ese día, las respuestas que quedan y una huella digital del email, que no permite recuperarlo.')}</li>
            </ul>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-4">
              {t('Antes de apagar, pode descarregar os seus dados em Privacidade e dados → Descarregar os meus dados. Mais informação na', 'Before deleting, you can download your data in Privacy and data → Download my data. More information in the', 'Antes de eliminar, puede descargar sus datos en Privacidad y datos → Descargar mis datos. Más información en la')}{' '}
              <a href="/privacy" className="text-brand-700 dark:text-brand-300 underline">{t('Política de Privacidade', 'Privacy Policy', 'Política de Privacidad')}</a>.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

export default DeleteAccountInfoPage;
