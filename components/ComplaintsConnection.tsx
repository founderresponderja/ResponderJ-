// Reclamações · ligação por regra no email do negócio (maqueta aprovada a 08/12/2026).
// O negócio cria UMA regra que reencaminha os avisos do Livro de Reclamações e do Portal da Queixa
// para o endereço Responder Já; continua a receber tudo no seu email. A Sofia guia os passos.
import React, { useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Loader2, MessageCircle, RefreshCw } from 'lucide-react';
import { useT } from '../utils/i18n';
import { setasNoGrupo } from '../utils/teclado';
import { Card, CardContent } from './ui/Card';

export type ConnectionState = 'por_ligar' | 'a_verificar' | 'ligado' | 'sem_resposta';
export interface ConnectionInfo {
  establishmentId: number;
  address: string;
  ownerEmail: string | null;
  forwardCode: string | null;
  lastInboundAt: string | null;
  testSentAt: string | null;
  testReceivedAt: string | null;
  state: ConnectionState;
}

type Provider = 'gmail' | 'outlook' | 'm365' | 'sapo' | 'outro';
export const FILTER_FROM = 'livroreclamacoes.pt OR portaldaqueixa.com OR teste-reclamacoes@responderja.pt';

const ComplaintsConnection: React.FC<{
  info: ConnectionInfo;
  businessName: string;
  onTest: () => Promise<void>;
  onRefresh: () => void;
  onCopy: (text: string, msg: string) => void;
}> = ({ info, businessName, onTest, onRefresh, onCopy }) => {
  const t = useT();
  const [provider, setProvider] = useState<Provider>('gmail');
  const [testing, setTesting] = useState(false);
  const [open, setOpen] = useState(info.state !== 'ligado');

  const stateBadge: Record<ConnectionState, { label: string; cls: string }> = {
    por_ligar: { label: t('À espera do primeiro email', 'Waiting for the first email', 'Esperando el primer email'), cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
    a_verificar: { label: t('A verificar… (o teste ainda não voltou)', 'Checking… (the test has not come back yet)', 'Comprobando… (la prueba aún no ha vuelto)'), cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
    ligado: { label: t('Regra de email ligada', 'Email rule connected', 'Regla de email conectada'), cls: 'bg-emerald-50 text-emerald-800' },
    sem_resposta: { label: t('O teste não voltou', 'The test did not come back', 'La prueba no ha vuelto'), cls: 'bg-red-50 text-red-700' },
  };
  // Um estado desconhecido não pode deitar abaixo o ecrã inteiro (visto na verificação de 14/12/2026).
  const badge = stateBadge[info.state] ?? stateBadge.por_ligar;

  const providers: { key: Provider; label: string }[] = [
    { key: 'gmail', label: 'Gmail' },
    { key: 'outlook', label: 'Outlook / Hotmail' },
    { key: 'm365', label: t('Microsoft 365 (empresa)', 'Microsoft 365 (business)', 'Microsoft 365 (empresa)') },
    { key: 'sapo', label: 'Sapo' },
    { key: 'outro', label: t('Outro', 'Other', 'Otro') },
  ];

  const Link: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 ml-1 px-2.5 py-1 rounded-lg border border-brand-600 text-brand-700 dark:text-brand-300 text-xs font-semibold hover:bg-brand-50 dark:hover:bg-brand-900/30">
      {children} <ExternalLink size={12} aria-hidden />
    </a>
  );

  const filterStep = (
    <>
      <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[12px] break-all">{FILTER_FROM}</code>
      <button type="button" onClick={() => onCopy(FILTER_FROM, t('Remetentes copiados.', 'Senders copied.', 'Remitentes copiados.'))} className="ml-1 text-xs text-brand-700 dark:text-brand-300 underline">{t('copiar', 'copy', 'copiar')}</button>
      <span className="block text-xs text-slate-500 mt-0.5">{t('O terceiro endereço serve para o teste do último passo.', 'The third address is for the test in the last step.', 'La tercera dirección sirve para la prueba del último paso.')}</span>
    </>
  );

  const steps: Record<Provider, React.ReactNode[]> = {
    gmail: [
      <>{t('No computador (a app do telemóvel não deixa), abra o Gmail → Definições → «Encaminhamento e POP/IMAP» → «Adicionar um endereço de encaminhamento» e cole o endereço.', 'On a computer (the phone app does not allow it), open Gmail → Settings → «Forwarding and POP/IMAP» → «Add a forwarding address» and paste the address.', 'En el ordenador (la app del móvil no lo permite), abra Gmail → Configuración → «Reenvío y correo POP/IMAP» → «Añadir una dirección de reenvío» y pegue la dirección.')}<Link href="https://mail.google.com/mail/u/0/#settings/fwdandpop">{t('Abrir no Gmail', 'Open in Gmail', 'Abrir en Gmail')}</Link></>,
      <>{t('O Gmail pede um código de confirmação. Ele chega aqui:', 'Gmail asks for a confirmation code. It arrives here:', 'Gmail pide un código de confirmación. Llega aquí:')}{' '}
        {info.forwardCode
          ? <><code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">{info.forwardCode}</code> <button type="button" onClick={() => onCopy(info.forwardCode!, t('Código copiado.', 'Code copied.', 'Código copiado.'))} className="text-xs text-brand-700 dark:text-brand-300 underline">{t('copiar', 'copy', 'copiar')}</button> <span className="text-xs text-emerald-700 dark:text-emerald-400">✓ {t('recebido', 'received', 'recibido')}</span></>
          : <span className="text-xs text-slate-500">{t('(ainda não chegou — atualize daqui a um minuto)', '(not here yet — refresh in a minute)', '(aún no ha llegado — actualice dentro de un minuto)')} <button type="button" onClick={onRefresh} className="underline">{t('atualizar', 'refresh', 'actualizar')}</button></span>}
        <span className="block text-xs text-slate-500 mt-0.5">{t('Cole-o no Gmail e confirme. Não ative o encaminhamento de todo o correio: só o filtro do passo seguinte.', 'Paste it into Gmail and confirm. Do not turn on forwarding for all mail: only the filter in the next step.', 'Péguelo en Gmail y confirme. No active el reenvío de todo el correo: solo el filtro del paso siguiente.')}</span></>,
      <>{t('Em «Filtros e endereços bloqueados» → «Criar novo filtro», no campo «De» cole:', 'In «Filters and Blocked Addresses» → «Create a new filter», in the «From» field paste:', 'En «Filtros y direcciones bloqueadas» → «Crear un filtro nuevo», en el campo «De» pegue:')} {filterStep}
        <span className="block mt-1">{t('Depois «Criar filtro» → marque «Encaminhar para» e escolha o endereço → «Criar filtro».', 'Then «Create filter» → tick «Forward it to» and choose the address → «Create filter».', 'Después «Crear filtro» → marque «Reenviar a» y elija la dirección → «Crear filtro».')}</span>
        <Link href="https://mail.google.com/mail/u/0/#settings/filters">{t('Abrir filtros', 'Open filters', 'Abrir filtros')}</Link></>,
    ],
    outlook: [
      <>{t('No navegador, abra o Outlook → Definições → «Correio» → «Regras» → «Adicionar nova regra».', 'In the browser, open Outlook → Settings → «Mail» → «Rules» → «Add new rule».', 'En el navegador, abra Outlook → Configuración → «Correo» → «Reglas» → «Agregar nueva regla».')}<Link href="https://outlook.live.com/mail/0/options/mail/rules">{t('Abrir regras', 'Open rules', 'Abrir reglas')}</Link></>,
      <>{t('Condição «De»: escreva os três remetentes, um de cada vez:', 'Condition «From»: enter the three senders, one at a time:', 'Condición «De»: escriba los tres remitentes, uno a uno:')} {filterStep}</>,
      <>{t('Ação: «Redirecionar para» o endereço (use «Redirecionar», não «Reencaminhar», para manter o remetente original) → Guardar.', 'Action: «Redirect to» the address (use «Redirect», not «Forward», to keep the original sender) → Save.', 'Acción: «Redirigir a» la dirección (use «Redirigir», no «Reenviar», para mantener el remitente original) → Guardar.')}</>,
    ],
    m365: [
      <>{t('Igual ao Outlook: Definições → «Correio» → «Regras» → «Adicionar nova regra».', 'Same as Outlook: Settings → «Mail» → «Rules» → «Add new rule».', 'Igual que Outlook: Configuración → «Correo» → «Reglas» → «Agregar nueva regla».')}<Link href="https://outlook.office.com/mail/options/mail/rules">{t('Abrir regras', 'Open rules', 'Abrir reglas')}</Link></>,
      <>{t('Condição «De»:', 'Condition «From»:', 'Condición «De»:')} {filterStep} {t('Ação: «Redirecionar para» o endereço → Guardar.', 'Action: «Redirect to» the address → Save.', 'Acción: «Redirigir a» la dirección → Guardar.')}</>,
      <>{t('Se o teste não voltar, a empresa pode ter o reencaminhamento para fora bloqueado. O administrador do Microsoft 365 tem de o permitir; a Sofia explica o que pedir.', 'If the test does not come back, your company may block forwarding outside. The Microsoft 365 administrator has to allow it; Sofia explains what to ask.', 'Si la prueba no vuelve, su empresa puede tener bloqueado el reenvío externo. El administrador de Microsoft 365 tiene que permitirlo; Sofia explica qué pedir.')}</>,
    ],
    sapo: [
      <>{t('No webmail do Sapo, abra as definições e procure «Filtros» (ou «Regras»).', 'In Sapo webmail, open the settings and look for «Filters» (or «Rules»).', 'En el webmail de Sapo, abra la configuración y busque «Filtros» (o «Reglas»).')}<Link href="https://mail.sapo.pt">{t('Abrir o Sapo Mail', 'Open Sapo Mail', 'Abrir Sapo Mail')}</Link></>,
      <>{t('Condição «De contém»:', 'Condition «From contains»:', 'Condición «De contiene»:')} {filterStep}</>,
      <>{t('Ação: reencaminhar (ou redirecionar) para o endereço → Guardar.', 'Action: forward (or redirect) to the address → Save.', 'Acción: reenviar (o redirigir) a la dirección → Guardar.')}</>,
    ],
    outro: [
      <>{t('Nas definições do seu email (iCloud, Yahoo, o email do seu site…), procure «Regras» ou «Filtros».', 'In your email settings (iCloud, Yahoo, your website\'s email…), look for «Rules» or «Filters».', 'En la configuración de su email (iCloud, Yahoo, el email de su web…), busque «Reglas» o «Filtros».')}</>,
      <>{t('Condição «De contém»:', 'Condition «From contains»:', 'Condición «De contiene»:')} {filterStep}</>,
      <>{t('Ação: reencaminhar ou redirecionar para o endereço. Se não encontrar, peça ajuda à Sofia.', 'Action: forward or redirect to the address. If you cannot find it, ask Sofia.', 'Acción: reenviar o redirigir a la dirección. Si no lo encuentra, pida ayuda a Sofia.')}</>,
    ],
  };

  const test = async () => {
    setTesting(true);
    try { await onTest(); } finally { setTesting(false); }
  };

  const askSofia = () => window.dispatchEvent(new CustomEvent('sofia:open', { detail: {
    message: t(`Ajuda-me a ligar as reclamações de ${businessName} ao Responder Já. O meu email é ${providers.find((p) => p.key === provider)?.label}.`,
      `Help me connect ${businessName}'s complaints to Responder Já. My email is ${providers.find((p) => p.key === provider)?.label}.`,
      `Ayúdame a conectar las reclamaciones de ${businessName} a Responder Já. Mi email es ${providers.find((p) => p.key === provider)?.label}.`),
  } }));

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t('Receber as reclamações aqui, sem reencaminhar à mão', 'Receive complaints here, without forwarding by hand', 'Recibir aquí las reclamaciones, sin reenviar a mano')}</h3>
          <div className="flex items-center gap-2">
            <span role="status" className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${badge.cls}`}>
              {info.state === 'ligado' ? <CheckCircle2 size={12} aria-hidden /> : <span className="w-2 h-2 rounded-full bg-current" aria-hidden />} {badge.label}
            </span>
            {info.state === 'ligado' && (
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-xs text-brand-700 dark:text-brand-300 underline">
                {open ? t('Esconder passos', 'Hide steps', 'Ocultar pasos') : t('Ver passos', 'Show steps', 'Ver pasos')}
              </button>
            )}
          </div>
        </div>
        {info.state === 'sem_resposta' && (
          <p role="alert" className="mt-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs px-3 py-2">
            {t('O email de teste não voltou. Se apagou ou mudou a regra, as reclamações continuam a chegar ao seu email mas deixam de aparecer aqui.', 'The test email did not come back. If you deleted or changed the rule, complaints still reach your email but stop showing here.', 'El email de prueba no ha vuelto. Si borró o cambió la regla, las reclamaciones siguen llegando a su email pero dejan de aparecer aquí.')}
          </p>
        )}
        {open && (
          <>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
              {t('Cria-se uma regra no email onde recebe os avisos do Livro de Reclamações e do Portal da Queixa. Daí em diante, cada aviso chega a si como sempre e uma cópia chega aqui sozinha.', 'You create one rule in the email where you get the Livro de Reclamações and Portal da Queixa notices. From then on, each notice reaches you as always and a copy arrives here by itself.', 'Se crea una regla en el email donde recibe los avisos del Livro de Reclamações y del Portal da Queixa. A partir de entonces, cada aviso le llega como siempre y una copia llega aquí sola.')}
            </p>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-3 mb-1.5" id="complaints-provider">{t('Qual é o seu email?', 'Which email do you use?', '¿Qué email usa?')}</p>
            <div role="radiogroup" aria-labelledby="complaints-provider" className="inline-flex flex-wrap rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-1 gap-1">
              {providers.map((p) => (
                <button key={p.key} type="button" role="radio" aria-checked={provider === p.key} tabIndex={provider === p.key ? 0 : -1} onKeyDown={setasNoGrupo} onClick={() => setProvider(p.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${provider === p.key ? 'bg-brand-600 text-white' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>{p.label}</button>
              ))}
            </div>
            <ol className="list-decimal pl-5 mt-3 space-y-2.5 text-sm text-slate-800 dark:text-slate-200">
              <li>
                <b>{t(`Copie o endereço de ${businessName}:`, `Copy ${businessName}'s address:`, `Copie la dirección de ${businessName}:`)}</b>
                <div className="flex gap-2 mt-1.5">
                  <code className="flex-1 min-w-0 truncate px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[13px]">{info.address}</code>
                  <button type="button" onClick={() => onCopy(info.address, t('Endereço copiado.', 'Address copied.', 'Dirección copiada.'))}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"><Copy size={13} aria-hidden /> {t('Copiar', 'Copy', 'Copiar')}</button>
                </div>
              </li>
              {steps[provider].map((s, i) => <li key={`${provider}-${i}`}>{s}</li>)}
              <li>
                <b>{t('Teste:', 'Test:', 'Prueba:')}</b>{' '}
                <button type="button" onClick={test} disabled={testing} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-50">
                  {testing ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <RefreshCw size={13} aria-hidden />} {t('Verificar ligação', 'Check connection', 'Comprobar conexión')}
                </button>
                <span className="block text-xs text-slate-500 mt-1">{t(`Enviamos um email de teste para ${info.ownerEmail || 'o seu email'}; se a regra estiver certa, ele volta aqui em poucos minutos. Todos os meses repetimos o teste sozinhos.`, `We send a test email to ${info.ownerEmail || 'your email'}; if the rule is right, it comes back here within minutes. We repeat the test every month.`, `Enviamos un email de prueba a ${info.ownerEmail || 'su email'}; si la regla es correcta, vuelve aquí en pocos minutos. Repetimos la prueba cada mes.`)}</span>
              </li>
            </ol>
            <div className="mt-3 flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 px-3 py-2.5">
              <span className="w-7 h-7 rounded-full bg-brand-600 text-white grid place-items-center font-bold text-xs shrink-0" aria-hidden>S</span>
              <div className="text-xs text-brand-800">
                <b>{t('Precisa de ajuda? Pergunte à Sofia.', 'Need help? Ask Sofia.', '¿Necesita ayuda? Pregunte a Sofia.')}</b>{' '}
                {t('Ela conhece os passos de cada email, explica um de cada vez e diz-lhe o que fazer se algum ecrã for diferente.', 'She knows the steps for each email, explains one at a time and tells you what to do if a screen looks different.', 'Conoce los pasos de cada email, los explica uno a uno y le dice qué hacer si alguna pantalla es distinta.')}
                <button type="button" onClick={askSofia} className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 text-white font-semibold"><MessageCircle size={12} aria-hidden /> {t('Configurar com a Sofia', 'Set up with Sofia', 'Configurar con Sofia')}</button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default ComplaintsConnection;
