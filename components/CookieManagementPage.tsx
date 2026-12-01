import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, 
  Shield, 
  BarChart, 
  Eye, 
  Megaphone, 
  Save, 
  RotateCcw, 
  Cookie, 
  Info,
  CheckCircle2
} from 'lucide-react';
import { Switch } from './ui/Switch';
import { useT, useLang, localeOf } from '../utils/i18n';
import { Card, CardContent, CardHeader } from './ui/Card';

// RJ-7.2: regista as escolhas no servidor. Com sessão ligada à conta; sem sessão, a um id anónimo do navegador.
async function recordCookieConsent(choices: Record<string, boolean>) {
  try {
    let anonId = localStorage.getItem('rj-anon-id');
    if (!anonId) {
      anonId = (crypto as any).randomUUID ? (crypto as any).randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
      localStorage.setItem('rj-anon-id', anonId as string);
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = await (window as any).Clerk?.session?.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    await fetch('/api/consents/cookies', { method: 'POST', headers, body: JSON.stringify({ ...choices, anonId }) });
  } catch {
    // o registo local continua a valer; não bloquear a página
  }
}

interface CookieManagementPageProps {
  onBack: () => void;
}

interface ConsentState {
  essential: boolean;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
}

const defaultConsent: ConsentState = {
  essential: true,
  analytics: false,
  functional: false,
  marketing: false
};

const CookieManagementPage: React.FC<CookieManagementPageProps> = ({ onBack }) => {
  const t = useT();
  const locale = localeOf(useLang());
  const [consent, setConsent] = useState<ConsentState>(defaultConsent);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [notification, setNotification] = useState<{type: 'success' | 'info', message: string} | null>(null);

  useEffect(() => {
    const savedConsent = localStorage.getItem("cookie-consent");
    const savedDate = localStorage.getItem("cookie-consent-date");
    
    if (savedConsent) {
      try {
        setConsent(JSON.parse(savedConsent));
      } catch {
        setConsent(defaultConsent);
      }
    }
    if (savedDate) {
      setLastUpdated(savedDate);
    }
  }, []);

  const showNotification = (type: 'success' | 'info', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleSave = () => {
    // Clear cookies for disabled categories
    if (!consent.analytics) {
      document.cookie = "_ga=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      document.cookie = "_gid=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    }
    if (!consent.functional) {
      document.cookie = "theme=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    }
    if (!consent.marketing) {
      document.cookie = "marketing_consent=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
    }

    const date = new Date().toISOString();
    localStorage.setItem("cookie-consent", JSON.stringify(consent));
    localStorage.setItem("cookie-consent-date", date);
    // RJ-7.2: fica também no registo de consentimentos do servidor (prova, com a versão da política).
    void recordCookieConsent(consent);
    
    setLastUpdated(date);
    showNotification('success', t('As suas preferências de cookies foram atualizadas.', 'Your cookie preferences have been updated.', 'Sus preferencias de cookies se han actualizado.'));
  };

  const handleReset = () => {
    setConsent(defaultConsent);
    showNotification('info', t('As preferências foram repostas para os valores por omissão.', 'Preferences were reset to the defaults.', 'Las preferencias se han restablecido a los valores por defecto.'));
  };

  const toggleCategory = (category: keyof ConsentState, value: boolean) => {
    if (category !== 'essential') {
      setConsent(prev => ({ ...prev, [category]: value }));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      {/* Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <button 
              onClick={onBack}
              className="flex items-center gap-2 text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('Voltar', 'Back', 'Volver')}
            </button>
            <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <span className="font-bold text-slate-800 dark:text-white">{t('Privacidade', 'Privacy', 'Privacidad')}</span>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center p-3 bg-brand-100 dark:bg-brand-900/30 rounded-2xl mb-4 text-brand-600 dark:text-brand-400">
            <Cookie className="w-8 h-8" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-4 text-slate-900 dark:text-white">{t('Gestão de Cookies', 'Cookie management', 'Gestión de cookies')}</h1>
          <p className="text-lg text-slate-600 dark:text-slate-400">
            {t('Controle as suas preferências de cookies e privacidade', 'Control your cookie and privacy preferences', 'Controle sus preferencias de cookies y privacidad')}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-500">
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('Conforme o RGPD', 'GDPR compliant', 'Conforme al RGPD')}</span>
            {lastUpdated && (
              <>
                <span className="mx-2">•</span>
                <span>{t('Última atualização', 'Last updated', 'Última actualización')}: {new Date(lastUpdated).toLocaleDateString(locale)}</span>
              </>
            )}
          </div>
        </div>

        {/* Current Status */}
        <Card className="mb-8 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <CardHeader>
            <h2 className="font-semibold tracking-tight text-lg flex items-center gap-2">
              <BarChart className="h-5 w-5 text-brand-500" aria-hidden />
              {t('Estado atual das preferências', 'Current preferences', 'Estado actual de las preferencias')}
            </h2>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: t('Essenciais', 'Essential', 'Esenciales'), active: consent.essential, color: 'bg-green-500' },
                { label: t('Análise', 'Analytics', 'Análisis'), active: consent.analytics, color: 'bg-blue-500' },
                { label: t('Funcionais', 'Functional', 'Funcionales'), active: consent.functional, color: 'bg-purple-500' },
                { label: 'Marketing', active: consent.marketing, color: 'bg-orange-500' },
              ].map((item) => (
                <div key={item.label} className="flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                  <div className={`w-3 h-3 rounded-full mb-2 ${item.active ? item.color : 'bg-slate-300 dark:bg-slate-700'}`} />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-500">{item.active ? t('Ativo', 'On', 'Activo') : t('Inativo', 'Off', 'Inactivo')}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Info */}
        <div className="mb-8 prose prose-slate dark:prose-invert max-w-none text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
          <p className="mb-4">
            {t('Os cookies são pequenos ficheiros de texto guardados no seu dispositivo quando visita um website. Utilizamos cookies para melhorar a sua experiência, personalizar conteúdo e analisar como utiliza a nossa plataforma.', 'Cookies are small text files stored on your device when you visit a website. We use cookies to improve your experience, personalise content and analyse how you use our platform.', 'Las cookies son pequeños archivos de texto que se guardan en su dispositivo al visitar un sitio web. Usamos cookies para mejorar su experiencia, personalizar el contenido y analizar cómo usa nuestra plataforma.')}
          </p>
          <p>
            {t('De acordo com a legislação europeia (RGPD e Diretiva ePrivacy), deve dar o seu consentimento para a utilização de cookies não essenciais. Pode gerir as suas preferências abaixo e alterá-las a qualquer momento.', 'Under European law (GDPR and the ePrivacy Directive), you must consent to the use of non-essential cookies. You can manage your preferences below and change them at any time.', 'Según la legislación europea (RGPD y Directiva ePrivacy), debe dar su consentimiento para el uso de cookies no esenciales. Puede gestionar sus preferencias abajo y cambiarlas en cualquier momento.')}
          </p>
        </div>

        {/* Controls */}
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Shield className="w-5 h-5" /> {t('Personalizar Preferências', 'Customise preferences', 'Personalizar preferencias')}
          </h2>

          {/* Essential */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-4">
                <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400 h-fit">
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="ck-essenciais" className="font-semibold text-lg text-slate-900 dark:text-white mb-1">{t('Cookies Essenciais', 'Essential cookies', 'Cookies esenciales')}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    {t('Estes cookies são absolutamente necessários para o funcionamento da plataforma e não podem ser desativados.', 'These cookies are strictly necessary for the platform to work and cannot be turned off.', 'Estas cookies son estrictamente necesarias para el funcionamiento de la plataforma y no se pueden desactivar.')}
                  </p>
                  <ul className="text-xs text-slate-500 dark:text-slate-500 space-y-1 list-disc pl-4">
                    <li>{t('Segurança e autenticação', 'Security and authentication', 'Seguridad y autenticación')}</li>
                    <li>{t('Gestão de sessão', 'Session management', 'Gestión de sesión')}</li>
                    <li>{t('Preferências de cookies', 'Cookie preferences', 'Preferencias de cookies')}</li>
                  </ul>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">{t('Obrigatório', 'Required', 'Obligatorio')}</span>
                <Switch checked={true} disabled aria-labelledby="ck-essenciais" />
              </div>
            </div>
          </div>

          {/* Analytics */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-4">
                <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg text-blue-600 dark:text-blue-400 h-fit">
                  <BarChart className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="ck-analise" className="font-semibold text-lg text-slate-900 dark:text-white mb-1">{t('Cookies de Análise', 'Analytics cookies', 'Cookies de análisis')}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    {t('Ajudam-nos a entender como utiliza a plataforma para podermos melhorar a experiência.', 'They help us understand how you use the platform so we can improve the experience.', 'Nos ayudan a entender cómo usa la plataforma para mejorar la experiencia.')}
                  </p>
                  <ul className="text-xs text-slate-500 dark:text-slate-500 space-y-1 list-disc pl-4">
                    <li>{t('Estatísticas de tráfego (Google Analytics)', 'Traffic statistics (Google Analytics)', 'Estadísticas de tráfico (Google Analytics)')}</li>
                    <li>{t('Páginas mais visitadas', 'Most visited pages', 'Páginas más visitadas')}</li>
                    <li>{t('Erros e performance', 'Errors and performance', 'Errores y rendimiento')}</li>
                  </ul>
                </div>
              </div>
              <Switch aria-labelledby="ck-analise"
                checked={consent.analytics} 
                onCheckedChange={(c) => toggleCategory('analytics', c)} 
              />
            </div>
          </div>

          {/* Functional */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-4">
                <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg text-purple-600 dark:text-purple-400 h-fit">
                  <Eye className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="ck-funcionais" className="font-semibold text-lg text-slate-900 dark:text-white mb-1">{t('Cookies Funcionais', 'Functional cookies', 'Cookies funcionales')}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    {t('Permitem que a plataforma se lembre das suas escolhas.', 'They let the platform remember your choices.', 'Permiten que la plataforma recuerde sus elecciones.')}
                  </p>
                  <ul className="text-xs text-slate-500 dark:text-slate-500 space-y-1 list-disc pl-4">
                    <li>{t('Preferência de idioma', 'Language preference', 'Preferencia de idioma')}</li>
                    <li>{t('Tema (Claro/Escuro)', 'Theme (light/dark)', 'Tema (claro/oscuro)')}</li>
                    <li>{t('Configurações de visualização', 'Display settings', 'Configuración de visualización')}</li>
                  </ul>
                </div>
              </div>
              <Switch aria-labelledby="ck-funcionais"
                checked={consent.functional} 
                onCheckedChange={(c) => toggleCategory('functional', c)} 
              />
            </div>
          </div>

          {/* Marketing */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-4">
                <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg text-orange-600 dark:text-orange-400 h-fit">
                  <Megaphone className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="ck-marketing" className="font-semibold text-lg text-slate-900 dark:text-white mb-1">{t('Cookies de Marketing', 'Marketing cookies', 'Cookies de marketing')}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    {t('Utilizados para mostrar conteúdo relevante e anúncios baseados nos seus interesses.', 'Used to show relevant content and ads based on your interests.', 'Se usan para mostrar contenido relevante y anuncios basados en sus intereses.')}
                  </p>
                  <ul className="text-xs text-slate-500 dark:text-slate-500 space-y-1 list-disc pl-4">
                    <li>{t('Integração com redes sociais', 'Social media integration', 'Integración con redes sociales')}</li>
                    <li>{t('Publicidade personalizada', 'Personalised advertising', 'Publicidad personalizada')}</li>
                    <li>{t('Medição de campanhas', 'Campaign measurement', 'Medición de campañas')}</li>
                  </ul>
                </div>
              </div>
              <Switch aria-labelledby="ck-marketing"
                checked={consent.marketing} 
                onCheckedChange={(c) => toggleCategory('marketing', c)} 
              />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-8 p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 sticky bottom-4 shadow-xl z-40">
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
              {t('Ao guardar, as suas preferências serão aplicadas imediatamente neste dispositivo.', 'When you save, your preferences apply immediately on this device.', 'Al guardar, sus preferencias se aplican de inmediato en este dispositivo.')}
            </p>
            <div className="flex w-full sm:w-auto gap-3">
              <button 
                onClick={handleReset}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-colors"
              >
                <RotateCcw className="w-4 h-4" /> {t('Repor', 'Reset', 'Restablecer')}
              </button>
              <button 
                onClick={handleSave}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-medium shadow-md transition-colors"
              >
                <Save className="w-4 h-4" /> {t('Guardar preferências', 'Save preferences', 'Guardar preferencias')}
              </button>
            </div>
          </div>
        </div>

        {/* Additional Info */}
        <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Info className="w-5 h-5" /> {t('Informações importantes', 'Important information', 'Información importante')}
          </h3>
          <div className="grid md:grid-cols-2 gap-8 text-sm text-slate-600 dark:text-slate-400">
            <div>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">{t('Retirada do Consentimento', 'Withdrawing consent', 'Retirada del consentimiento')}</h4>
              <p className="mb-4">
                {t('Pode retirar o seu consentimento a qualquer momento alterando as definições nesta página.', 'You can withdraw your consent at any time by changing the settings on this page.', 'Puede retirar su consentimiento en cualquier momento cambiando la configuración en esta página.')}
              </p>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">{t('Duração', 'Duration', 'Duración')}</h4>
              <ul className="list-disc pl-4 space-y-1">
                <li>{t('Sessão: Eliminados ao fechar o navegador', 'Session: deleted when you close the browser', 'Sesión: se eliminan al cerrar el navegador')}</li>
                <li>{t('Persistentes: Até 2 anos ou eliminação manual', 'Persistent: up to 2 years or until deleted manually', 'Persistentes: hasta 2 años o eliminación manual')}</li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">{t('Cookies de Terceiros', 'Third-party cookies', 'Cookies de terceros')}</h4>
              <p className="mb-2">{t('Utilizamos serviços de confiança que podem configurar cookies:', 'We use trusted services that may set cookies:', 'Usamos servicios de confianza que pueden instalar cookies:')}</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>{t('Google Analytics (Análise)', 'Google Analytics (analytics)', 'Google Analytics (análisis)')}</li>
                <li>{t('Stripe (Pagamentos)', 'Stripe (payments)', 'Stripe (pagos)')}</li>
                <li>Clerk ({t('autenticação', 'authentication', 'autenticación')})</li>
                <li>Vercel ({t('alojamento', 'hosting', 'alojamiento')})</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Notification Toast */}
        {notification && (
          <div className={`fixed bottom-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-xl z-50 animate-fade-in flex items-center gap-3 ${
            notification.type === 'success' 
              ? 'bg-green-700 text-white' 
              : 'bg-slate-800 text-white'
          }`}>
            {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <Info className="w-5 h-5" />}
            <span className="font-medium text-sm">{notification.message}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default CookieManagementPage;