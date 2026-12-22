
import React, { useState, useEffect } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { 
  Package, 
  Euro, 
  Download, 
  Zap, 
  Briefcase, 
  Shield, 
  Activity,
  FileText,
  Clock,
  CreditCard,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X
} from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/Tabs';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { Theme } from '../App';
import { translations, Language } from '../utils/translations';
import { useAuth } from '@clerk/clerk-react';
import { buildAuthHeaders } from '../utils/api';
import { notifyError } from '../utils/notify';
import { formatEur, PLANS, normalizePlan, planBullets, VAT_NOTE, type PlanKey } from '../shared/plans';
import { useSubscription } from '../hooks/useSubscription';

interface BillingPageProps {
  theme?: Theme;
  lang: Language;
  /** Veio agora do portal do cliente do Stripe (/?portal=return): mostra o aviso. */
  returnedFromPortal?: boolean;
  onDismissPortalNotice?: () => void;
}

const BillingPage: React.FC<BillingPageProps> = ({ theme, lang, returnedFromPortal = false, onDismissPortalNotice }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [billingInfo, setBillingInfo] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [redirecting, setRedirecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { getToken } = useAuth();
  // Antes do «if (loading) return»: os hooks não podem vir depois de um return condicional.
  const sub = useSubscription();

  const t = translations[lang].app.billing;
  const tr = useT();
  const locale = localeOf(lang);

  useEffect(() => {
    fetchBillingInfo();
  }, []);

  // silent: o «Atualizar» do aviso do portal não tira a página do ecrã (o foco fica no botão).
  const fetchBillingInfo = async ({ silent = false }: { silent?: boolean } = {}) => {
    try {
      setError(null);
      if (!silent) setLoading(true);
      const res = await fetch('/api/billing/info', { headers: await buildAuthHeaders({ getToken }) });
      
      if (!res.ok) {
        if (res.status === 401) {
             throw new Error(tr('A sessão expirou. Entre de novo na conta.', 'Your session has expired. Please sign in again.', 'La sesión ha caducado. Vuelva a iniciar sesión.'));
        }
        throw new Error(tr('Não foi possível carregar as informações de faturação.', 'Could not load the billing information.', 'No se pudo cargar la información de facturación.'));
      }
      
      const data = await res.json();
      setBillingInfo(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message);
      // Fallback to safe defaults if API fails in dev mode without DB
      setBillingInfo({
          subscription: null,
          credits: 0,
          invoices: [],
          currentPlan: 'free'
      });
    } finally {
      setLoading(false);
    }
  };

  // RJ-3.2: sem subscrição -> checkout do Stripe; com subscrição -> portal do Stripe
  // (mudar de plano, cancelar, atualizar o cartão). Antes só mostrava um alerta.
  const openStripe = async (path: string, body: unknown) => {
      setRedirecting(true);
      try {
          const res = await fetch(path, { method: 'POST', headers: await buildAuthHeaders({ getToken }), body: JSON.stringify(body) });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.url) throw new Error(data?.error || data?.message || tr('Não foi possível abrir o Stripe.', 'Could not open Stripe.', 'No se pudo abrir Stripe.'));
          window.location.href = data.url;
      } catch (e: any) {
          notifyError(e?.message || tr('Não foi possível abrir o Stripe.', 'Could not open Stripe.', 'No se pudo abrir Stripe.'));
          setRedirecting(false);
      }
  };
  // aria-disabled em vez de disabled: um botão desativado perde o foco do teclado.
  const refreshAfterPortal = async () => {
      if (refreshing) return;
      setRefreshing(true);
      try { await Promise.all([fetchBillingInfo({ silent: true }), sub.refresh()]); }
      finally { setRefreshing(false); }
  };
  const handleManage = () => openStripe('/api/billing/portal', {});
  const handleUpgrade = async (planId: string) => {
      if (billingInfo?.subscription) return handleManage();
      return openStripe('/api/billing/create-checkout-session', { planId });
  };

  // Helper functions
  const getStatusColor = (status: string) => {
    switch(status) {
      case "paid": return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
      case "trialing": return "bg-brand-100 text-brand-800 dark:bg-brand-900/30 dark:text-brand-300";
      case "active": return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
      case "pending": return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300";
      case "failed": case "past_due": return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300";
      default: return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300";
    }
  };

  const getStatusLabel = (status: string) => {
    // Basic mapping, could be expanded for more complex statuses or use translation if needed
    switch(status) {
      case "paid": return tr("Pago", "Paid", "Pagado");
      case "active": return tr("Ativo", "Active", "Activo");
      case "pending": return tr("Pendente", "Pending", "Pendiente");
      case "failed": return tr("Falhado", "Failed", "Fallido");
      case "past_due": return tr("Em atraso", "Past due", "Atrasado");
      case "cancelled": return tr("Cancelado", "Cancelled", "Cancelado");
      case "trialing": return tr("Em teste", "Trial", "En prueba");
      default: return status || tr("Inativo", "Inactive", "Inactivo");
    }
  };

  const getPlanIcon = (plan: string) => {
    if (!plan) return <Package className="w-5 h-5 text-gray-600 dark:text-gray-400" />;
    switch(plan.toLowerCase()) {
      case "agency": return <Shield className="w-5 h-5 text-purple-600 dark:text-purple-400" />;
      case "pro": return <Briefcase className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
      case "starter": return <Zap className="w-5 h-5 text-green-600 dark:text-green-400" />;
      default: return <Package className="w-5 h-5 text-gray-600 dark:text-gray-400" />;
    }
  };

  if (loading) {
      return (
          <div role="status" className="flex justify-center items-center h-96">
              <span className="sr-only">{tr('A carregar…', 'Loading…', 'Cargando…')}</span>
              <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
          </div>
      );
  }

  const subscription = billingInfo?.subscription;
  // O plano, os créditos e os limites vêm da mesma fonte que o Resumo (useSubscription); antes,
  // sem subscrição no Stripe, aparecia «Plano Gratuito», «Inativo», 10 respostas e utilizadores «∞».
  const planDef = PLANS[normalizePlan(sub.planId)];
  const currentPlanName = subscription?.plan?.name || planDef.label;
  const credits = sub.creditsRemaining ?? billingInfo?.credits ?? 0;
  const monthlyLimit = subscription?.plan?.monthlyResponses || planDef.monthlyResponses;
  const usersLimit = planDef.users;
  const statusKey = subscription?.status || sub.status; // «trialing» só vem do próprio Stripe
  const invoices = billingInfo?.invoices || [];

  return (
    <div className="animate-fade-in space-y-6">
        <div className="flex justify-between items-start">
            <div>
                <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{t.title}</h2>
                <p className="text-slate-500 dark:text-slate-400">{t.subtitle}</p>
            </div>
            {error && (
                <div role="alert" className="bg-red-50 text-red-600 px-4 py-2 rounded-lg text-sm border border-red-100 flex items-center gap-2">
                    <AlertCircle size={16} /> {error}
                </div>
            )}
        </div>

        {returnedFromPortal && (
            <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                <CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="flex-1">
                    <p className="font-semibold">{tr('Voltou da gestão da subscrição', "You're back from managing your subscription", 'Ha vuelto de la gestión de la suscripción')}</p>
                    <p>{tr('Os dados abaixo foram lidos de novo. Se mudou alguma coisa e ainda não aparece, toque em «Atualizar».', "The details below were loaded again. If you changed something and it doesn't show yet, tap “Refresh”.", 'Los datos de abajo se han cargado de nuevo. Si cambió algo y aún no aparece, toque «Actualizar».')}</p>
                    <button
                        type="button"
                        onClick={refreshAfterPortal}
                        aria-disabled={refreshing}
                        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                    >
                        {refreshing && <Loader2 size={14} aria-hidden="true" className="animate-spin" />}
                        {refreshing ? tr('A atualizar…', 'Refreshing…', 'Actualizando…') : tr('Atualizar', 'Refresh', 'Actualizar')}
                    </button>
                </div>
                {onDismissPortalNotice && (
                    <button
                        type="button"
                        onClick={onDismissPortalNotice}
                        aria-label={tr('Fechar o aviso', 'Close the notice', 'Cerrar el aviso')}
                        className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                        <X size={16} aria-hidden="true" />
                    </button>
                )}
            </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList aria-label={t.title} className="grid w-full grid-cols-4 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <TabsTrigger value="overview" className="rounded-lg">{t.tabs.overview}</TabsTrigger>
                <TabsTrigger value="subscription" className="rounded-lg">{t.tabs.subscription}</TabsTrigger>
                <TabsTrigger value="invoices" className="rounded-lg">{t.tabs.invoices}</TabsTrigger>
                <TabsTrigger value="usage" className="rounded-lg">{t.tabs.usage}</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
                <Card className="border-0 shadow-xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg">
                                    {getPlanIcon(currentPlanName)}
                                </div>
                                <div>
                                    <CardTitle className="text-lg">{t.plan} {currentPlanName}</CardTitle>
                                    <p className="text-sm text-slate-600 dark:text-slate-400">
                                        {subscription ? `${formatEur(Number(subscription.plan.price))}${translations[lang].pricing.month}` : tr('Sem custos', 'No cost', 'Sin coste')} 
                                        {subscription && (subscription.cancelAtPeriodEnd
                                            ? ` • ${tr('Cancelada: termina a', 'Cancelled: ends on', 'Cancelada: termina el')} ${new Date(subscription.currentPeriodEnd).toLocaleDateString(locale)}`
                                            : ` • ${tr('Renovação:', 'Renews:', 'Renovación:')} ${new Date(subscription.currentPeriodEnd).toLocaleDateString(locale)}`)}
                                    </p>
                                </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${getStatusColor(statusKey)}`}>
                                {getStatusLabel(statusKey)}
                            </span>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 dark:border-slate-800 pt-6">
                            <div className="text-center p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                <p className="text-2xl font-bold text-slate-900 dark:text-white">{credits}</p>
                                <p className="text-sm text-slate-600 dark:text-slate-400">{t.availableCredits}</p>
                            </div>
                            <div className="text-center p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                                    {monthlyLimit}
                                </p>
                                <p className="text-sm text-slate-600 dark:text-slate-400">{t.monthlyLimit}</p>
                            </div>
                            <div className="text-center p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                                    {usersLimit === -1 ? tr('Ilimitados', 'Unlimited', 'Ilimitados') : usersLimit}
                                </p>
                                <p className="text-sm text-slate-600 dark:text-slate-400">{t.users}</p>
                            </div>
                        </div>
                        {subscription?.status === 'past_due' && (
                            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                                {tr('O último pagamento falhou. O plano continua ativo enquanto o Stripe volta a tentar; atualize o cartão para evitar a interrupção.', 'The last payment failed. The plan stays active while Stripe retries; update your card to avoid an interruption.', 'El último pago ha fallado. El plan sigue activo mientras Stripe vuelve a intentarlo; actualice la tarjeta para evitar la interrupción.')}
                            </div>
                        )}
                        <div className="flex gap-3 mt-6">
                            {subscription && (
                                <button
                                    onClick={handleManage}
                                    disabled={redirecting}
                                    className="border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-60"
                                >
                                    {tr('Gerir subscrição e pagamento', 'Manage subscription and payment', 'Gestionar suscripción y pago')}
                                </button>
                            )}
                            <button 
                                onClick={() => setActiveTab('subscription')}
                                className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                            >
                                {subscription ? t.managePlan : t.upgrade}
                            </button>
                        </div>
                    </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <Card className="border-0 shadow-lg bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                        <CardContent className="p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">{t.monthlyValue}</p>
                                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{formatEur(Number(subscription?.plan?.price || 0))} <span className="block text-xs font-normal text-slate-500">{tr(VAT_NOTE.pt, VAT_NOTE.en, VAT_NOTE.es)}</span></p>
                                </div>
                                <Euro className="w-8 h-8 text-green-600" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="border-0 shadow-lg bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                        <CardContent className="p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">{t.creditsStatus}</p>
                                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{credits > 10 ? 'OK' : tr('Baixo', 'Low', 'Bajo')}</p>
                                </div>
                                <Activity className={`w-8 h-8 ${credits > 10 ? 'text-blue-600' : 'text-amber-500'}`} />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="border-0 shadow-lg bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                        <CardContent className="p-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">{t.paidInvoices}</p>
                                    <p className="text-3xl font-bold text-slate-900 dark:text-white">{invoices.length}</p>
                                </div>
                                <FileText className="w-8 h-8 text-purple-600" />
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </TabsContent>

            <TabsContent value="subscription" className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {Object.values(billingInfo?.availablePlans || {}).map((plan: any) => (
                        <div key={plan.id} className={`p-6 rounded-xl border-2 transition-all ${
                            currentPlanName === plan.name 
                                ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20' 
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-200'
                        }`}>
                            <div className="flex justify-between items-start mb-4">
                                <h3 className="font-bold text-lg text-slate-900 dark:text-white">{plan.name}</h3>
                                {currentPlanName === plan.name && (
                                    <span className="bg-brand-600 text-white text-xs px-2 py-1 rounded-full">{t.current}</span>
                                )}
                            </div>
                            <div className="mb-6">
                                <span className="text-3xl font-bold text-slate-900 dark:text-white">{formatEur(Number(plan.price))}</span>
                                <span className="text-slate-500">{translations[lang].pricing.month}</span>
                            </div>
                            <ul className="space-y-3 mb-6">
                                {(PLANS[plan.id as PlanKey] ? planBullets(plan.id as PlanKey, lang) : plan.features).slice(0, 4).map((feature: string, i: number) => (
                                    <li key={i} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                                        <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                                        {feature}
                                    </li>
                                ))}
                            </ul>
                            <button 
                                onClick={() => handleUpgrade(plan.id)}
                                disabled={currentPlanName === plan.name || redirecting}
                                aria-label={`${currentPlanName === plan.name ? t.current : t.select}: ${plan.name}`}
                                className={`w-full py-2 rounded-lg text-sm font-medium transition-colors ${
                                    currentPlanName === plan.name
                                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                                        : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                                }`}
                            >
                                {currentPlanName === plan.name ? t.current : t.select}
                            </button>
                        </div>
                    ))}
                </div>
            </TabsContent>

            <TabsContent value="invoices" className="space-y-6">
                <Card className="border-0 shadow-xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
                    <CardContent className="p-6">
                        {invoices.length === 0 ? (
                            <div className="text-center py-8 text-slate-500">
                                {tr('Nenhuma fatura encontrada.', 'No invoices found.', 'No se encontraron facturas.')}
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {invoices.map((invoice: any) => (
                                    <div key={invoice.id} className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3 mb-2">
                                                <h3 className="font-semibold text-slate-900 dark:text-white text-sm">#{invoice.id.slice(-8)}</h3>
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getStatusColor(invoice.status)}`}>
                                                    {getStatusLabel(invoice.status)}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-500">
                                                <span>{tr('Data', 'Date', 'Fecha')}: {new Date(invoice.date).toLocaleDateString(locale)}</span>
                                                <span>{tr('Valor', 'Amount', 'Importe')}: {formatEur(Number(invoice.amount))}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <a 
                                                href={invoice.invoiceUrl} 
                                                aria-label={`PDF ${tr('da fatura', 'of invoice', 'de la factura')} #${invoice.id.slice(-8)}`}
                                                target="_blank" 
                                                rel="noreferrer"
                                                className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 rounded text-xs font-medium transition-colors text-slate-700 dark:text-slate-300"
                                            >
                                                <Download className="w-3 h-3" /> PDF
                                            </a>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </TabsContent>
            
            <TabsContent value="usage">
                <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                    <Activity className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-4" />
                    <p className="text-slate-500 dark:text-slate-400">{tr('O histórico detalhado de utilização estará disponível em breve.', 'Detailed usage history is coming soon.', 'El historial detallado de uso estará disponible pronto.')}</p>
                </div>
            </TabsContent>
        </Tabs>
    </div>
  );
};

export default BillingPage;
