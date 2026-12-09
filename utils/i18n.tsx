// Línguas da área de cliente (PT, EN, ES). O ecrã principal (MainApp) põe a língua escolhida no
// contexto; cada ecrã usa useT() e escreve o texto nas três línguas no próprio sítio:
//   const t = useT();  t('Reclamações', 'Complaints', 'Reclamaciones')
// Assim nenhum texto fica só em português por esquecimento de uma chave.
import React, { createContext, useCallback, useContext } from 'react';
import type { Language } from './translations';
import { pick, setUiLang } from './i18n-core';
export { pick, localeOf, greetingName } from './i18n-core';

const LangContext = createContext<Language>('pt');

export function LangProvider({ lang, children }: { lang: Language; children: React.ReactNode }) {
  setUiLang(lang);
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

/**
 * A mesma função enquanto a língua não muda. Antes era uma função nova em cada desenho: os ecrãs que a
 * punham nas dependências de useCallback/useEffect (Reclamações) voltavam a carregar sem parar, até o
 * servidor responder 429 «Muitas requisições» em ciclo (09/12/2026).
 */
export function useT() {
  const lang = useLang();
  return useCallback((pt: string, en: string, es: string) => pick(lang, pt, en, es), [lang]);
}

