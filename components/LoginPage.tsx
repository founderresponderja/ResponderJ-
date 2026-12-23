import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { SignIn, useAuth } from '@clerk/clerk-react';
import { translations, Language } from '../utils/translations';
import { Theme } from '../App';
import { Logo } from './Logo';
import { Preferencias } from './Preferencias';
import { CLERK_BOTAO, clerkVariables } from '../lib/clerk-appearance';

interface LoginPageProps {
  onLoginSuccess: () => void;
  onBack: () => void;
  onRegister: () => void;
  lang: Language;
  theme: Theme;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onBack, onRegister, lang, theme }) => {
  const { isSignedIn } = useAuth();
  const t = translations[lang].login;
  const nav = translations[lang].nav;

  React.useEffect(() => {
    if (isSignedIn) {
      onLoginSuccess();
    }
  }, [isSignedIn, onLoginSuccess]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 transition-colors duration-300">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-800 overflow-hidden">
        <div className="p-8">
          <div className="mb-4 flex items-center justify-between">
            <button 
              onClick={onBack}
              className="flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white text-sm transition-colors"
            >
              <ArrowLeft size={16} aria-hidden /> {nav.back}
            </button>
            <Preferencias className="-mr-3" />
          </div>

          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-brand-50 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 p-3">
              <Logo className="w-full h-full" />
            </div>
          </div>
          
          <h1 className="text-2xl font-bold text-center text-slate-900 dark:text-white mb-2">{t.welcome}</h1>
          <p className="text-center text-slate-500 dark:text-slate-400 mb-8">{t.subtitle}</p>

          <div className="flex justify-center">
            <SignIn
              routing="virtual"
              signUpUrl="/register"
              fallbackRedirectUrl="/"
              appearance={{
                variables: clerkVariables(theme),
                elements: {
                  card: 'shadow-none border-0 bg-transparent',
                  headerTitle: 'hidden',
                  headerSubtitle: 'hidden',
                  socialButtonsBlockButton: 'rounded-lg',
                  formButtonPrimary: CLERK_BOTAO,
                },
              }}
            />
          </div>

          <div className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.noAccount} <button onClick={onRegister} className="text-brand-600 dark:text-brand-400 font-bold hover:underline">{t.create}</button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default LoginPage;