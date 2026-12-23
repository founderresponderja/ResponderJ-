
import React from 'react';
import { useT } from '../utils/i18n';
import { ArrowLeft } from 'lucide-react';
import { SignUp, useAuth } from '@clerk/clerk-react';
import { Language } from '../utils/translations';
import { Theme } from '../App';
import { Logo } from './Logo';
import { Preferencias } from './Preferencias';
import { CLERK_BOTAO, clerkVariables } from '../lib/clerk-appearance';

interface RegisterPageProps {
  onRegisterSuccess: () => void;
  onLoginClick: () => void;
  onBack: () => void;
  lang: Language;
  theme: Theme;
}

const RegisterPage: React.FC<RegisterPageProps> = ({ onRegisterSuccess, onLoginClick, onBack, lang, theme }) => {
  const tr = useT();
  const { isSignedIn } = useAuth();

  React.useEffect(() => {
    if (isSignedIn) {
      onRegisterSuccess();
    }
  }, [isSignedIn, onRegisterSuccess]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 transition-colors duration-300">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-800 overflow-hidden">
        <div className="p-8">
          <div className="mb-4 flex items-center justify-between">
            <button 
              onClick={onBack}
              className="flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white text-sm transition-colors"
            >
              <ArrowLeft size={16} aria-hidden /> {tr('Voltar', 'Back', 'Volver')}
            </button>
            <Preferencias className="-mr-3" />
          </div>

          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-brand-50 dark:bg-brand-900/30 rounded-2xl flex items-center justify-center text-brand-600 dark:text-brand-400 p-3">
              <Logo className="w-full h-full" />
            </div>
          </div>
          
          <h1 className="text-2xl font-bold text-center text-slate-900 dark:text-white mb-2">{tr('Criar conta', 'Create account', 'Crear cuenta')}</h1>
          <p className="text-center text-slate-500 dark:text-slate-400 mb-8">{tr('Junte-se ao Responder Já', 'Join Responder Já', 'Únase a Responder Já')}</p>

          <div className="flex justify-center">
            <SignUp
              routing="virtual"
              signInUrl="/login"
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
            {tr('Já tem conta?', 'Already have an account?', '¿Ya tiene cuenta?')} <button onClick={onLoginClick} className="text-brand-600 dark:text-brand-400 font-bold hover:underline">{tr('Entrar', 'Sign in', 'Entrar')}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
    