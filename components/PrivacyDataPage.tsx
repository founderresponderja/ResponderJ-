// RJ-7.1: os dados pessoais do titular (RGPD): exportar tudo e apagar a conta.
import React, { useEffect, useState } from 'react';
import { useT } from '../utils/i18n';
import { Download, Trash2, ShieldCheck, Loader2, Mail } from 'lucide-react';
import { useAuth, useClerk, useUser } from '@clerk/clerk-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';

const PrivacyDataPage: React.FC<{ hideTitle?: boolean }> = ({ hideTitle = false }) => {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const { user } = useUser();
  const t = useT();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const accountEmail = user?.primaryEmailAddress?.emailAddress || '';
  // RJ-13.5: relatório semanal por email.
  const [weeklyReport, setWeeklyReport] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const headers = await buildAuthHeaders({ getToken });
        const res = await fetch('/api/account/preferences', { headers });
        if (res.ok) setWeeklyReport(Boolean((await res.json()).weeklyReport));
      } catch { /* fica por mostrar */ }
    })();
  }, [getToken]);

  const toggleWeeklyReport = async (value: boolean) => {
    const previous = weeklyReport;
    setWeeklyReport(value);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch('/api/account/preferences', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ weeklyReport: value }),
      });
      if (!res.ok) throw new Error();
      notifySuccess(value ? t('Relatório semanal ligado.', 'Weekly report on.', 'Informe semanal activado.') : t('Relatório semanal desligado.', 'Weekly report off.', 'Informe semanal desactivado.'));
    } catch {
      setWeeklyReport(previous);
      notifyError(t('Não foi possível guardar. Tente novamente.', 'Could not save. Please try again.', 'No se pudo guardar. Inténtelo de nuevo.'));
    }
  };

  const handleExport = async (format: 'html' | 'json') => {
    setExporting(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch(`/api/account/export${format === 'html' ? '?format=html' : ''}`, { headers });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.message || t('Falha na exportação', 'Export failed', 'Error en la exportación'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `responder-ja-dados-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      notifySuccess(t('Os seus dados foram descarregados.', 'Your data has been downloaded.', 'Sus datos se han descargado.'));
    } catch (error: any) {
      notifyError(error?.message || t('Não foi possível exportar os dados.', 'Could not export the data.', 'No se pudieron exportar los datos.'));
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const headers = await buildAuthHeaders({ getToken });
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || t('Não foi possível apagar a conta.', 'Could not delete the account.', 'No se pudo eliminar la cuenta.'));
      notifySuccess(t('A sua conta e os seus dados foram apagados.', 'Your account and data have been deleted.', 'Su cuenta y sus datos se han eliminado.'));
      await signOut().catch(() => {});
      window.location.href = '/';
    } catch (error: any) {
      notifyError(error?.message || t('Não foi possível apagar a conta.', 'Could not delete the account.', 'No se pudo eliminar la cuenta.'));
      setDeleting(false);
    }
  };

  const canDelete = confirmEmail.trim().toLowerCase() === accountEmail.toLowerCase() && accountEmail.length > 0;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Sem plano ativo (NoPlanPrivacyView), o título vai no cabeçalho da página. */}
      {!hideTitle && (
        <div className="flex items-center gap-3">
          <ShieldCheck className="text-brand-600" />
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')}</h2>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle nivel={hideTitle ? 'h2' : 'h3'}>{t('Descarregar os meus dados', 'Download my data', 'Descargar mis datos')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t('Um ficheiro com todos os dados da sua conta: perfil, negócios, avaliações, respostas, regras, créditos e equipa. Por segurança, não inclui os acessos às plataformas ligadas.',
              'A file with all your account data: profile, businesses, reviews, replies, rules, credits and team. For security, it does not include access to connected platforms.',
              'Un archivo con todos los datos de su cuenta: perfil, negocios, reseñas, respuestas, reglas, créditos y equipo. Por seguridad, no incluye los accesos a las plataformas conectadas.')}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handleExport('html')}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {t('Descarregar (fácil de ler)', 'Download (easy to read)', 'Descargar (fácil de leer)')}
            </button>
            <button
              onClick={() => handleExport('json')}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download size={16} />
              {t('Descarregar (JSON, para outros serviços)', 'Download (JSON, for other services)', 'Descargar (JSON, para otros servicios)')}
            </button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle nivel={hideTitle ? 'h2' : 'h3'} className="flex items-center gap-2"><Mail size={18} aria-hidden /> Emails</CardTitle>
        </CardHeader>
        <CardContent>
          <label htmlFor="privacydat-133" className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
            <input id="privacydat-133"
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={weeklyReport ?? true}
              disabled={weeklyReport === null}
              onChange={(e) => toggleWeeklyReport(e.target.checked)}
            />
            <span>
              <strong className="font-semibold">{t('Relatório semanal', 'Weekly report', 'Informe semanal')}</strong>
              <span className="block text-slate-500 dark:text-slate-400">{t('Às segundas: avaliações da semana, o que os clientes repetem e o que mudar.', 'On Mondays: the week’s reviews, what customers keep saying and what to change.', 'Los lunes: reseñas de la semana, lo que repiten los clientes y qué cambiar.')}</span>
            </span>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle nivel={hideTitle ? 'h2' : 'h3'}>{t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-slate-600 dark:text-slate-400 space-y-2">
            <p>{t('Isto apaga de forma definitiva a conta e todos os dados associados. Não é possível desfazer.', 'This permanently deletes the account and all related data. It cannot be undone.', 'Esto elimina de forma definitiva la cuenta y todos los datos asociados. No se puede deshacer.')}</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>{t('A subscrição é cancelada de imediato, sem mais cobranças. As faturas já emitidas ficam com o Stripe, que é obrigado por lei a guardá-las.', 'The subscription is cancelled immediately, with no further charges. Invoices already issued stay with Stripe, which is required by law to keep them.', 'La suscripción se cancela de inmediato, sin más cobros. Las facturas ya emitidas quedan en Stripe, que está obligado por ley a guardarlas.')}</li>
              <li>{t('As respostas já publicadas no Google ou no Facebook continuam lá; pode apagá-las antes, na Caixa de entrada.', 'Replies already published on Google or Facebook stay there; you can delete them first, in the Inbox.', 'Las respuestas ya publicadas en Google o Facebook siguen allí; puede borrarlas antes, en la Bandeja de entrada.')}</li>
              <li>{t('Se for dono de uma agência, a agência e o acesso dos membros da equipa também são apagados.', 'If you own an agency, the agency and the team members’ access are deleted too.', 'Si es propietario de una agencia, la agencia y el acceso de los miembros del equipo también se eliminan.')}</li>
              {/* Fotos e vídeos do Social: regra lifecycle do bucket (MEDIA_LIMITS.retentionDays), não apagados com a conta. */}
              <li>{t('As fotos e os vídeos das Redes sociais, enviados ou criados com IA, deixam de estar acessíveis pela conta e são apagados automaticamente ao fim de 30 dias, contados desde que foram enviados ou criados.', 'Social media photos and videos, uploaded or created with AI, stop being accessible through the account and are deleted automatically after 30 days, counted from when they were uploaded or created.', 'Las fotos y los vídeos de Redes sociales, enviados o creados con IA, dejan de estar accesibles desde la cuenta y se eliminan automáticamente al cabo de 30 días, contados desde que se enviaron o crearon.')}</li>
              <li>{t('No plano Gratuito, o mês não recomeça: até ao dia em que as respostas renovavam (30 dias no máximo), uma conta nova com o mesmo email continua o mês da anterior, com as respostas e os textos já usados. Para isso guardamos só esse dia, as respostas que restam e uma impressão digital do email, que não permite recuperá-lo.', 'On the Free plan, the month does not start over: until the day your replies were due to renew (30 days at most), a new account with the same email continues the previous one’s month, with the replies and texts already used. For this we keep only that day, the replies left and a fingerprint of the email, which cannot be turned back into it.', 'En el plan Gratuito, el mes no vuelve a empezar: hasta el día en que se renovaban las respuestas (30 días como máximo), una cuenta nueva con el mismo email continúa el mes de la anterior, con las respuestas y los textos ya usados. Para ello guardamos solo ese día, las respuestas que quedan y una huella digital del email, que no permite recuperarlo.')}</li>
            </ul>
          </div>
          <label htmlFor="privacy-confirm-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            {t('Para confirmar, escreva o email da conta', 'To confirm, type the account email', 'Para confirmar, escriba el email de la cuenta')} ({accountEmail || '...'}):
          </label>
          <input
            id="privacy-confirm-email"
            type="email"
            value={confirmEmail}
            onChange={(e) => setConfirmEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-sm"
            autoComplete="off"
          />
          <button
            onClick={handleDelete}
            disabled={!canDelete || deleting}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            {t('Apagar definitivamente', 'Delete permanently', 'Eliminar definitivamente')}
          </button>
        </CardContent>
      </Card>
    </div>
  );
};

export default PrivacyDataPage;
