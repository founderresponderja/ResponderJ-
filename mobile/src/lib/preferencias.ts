// Aspeto (claro/escuro) e língua da app: aplica o que está guardado no telemóvel ao abrir e guarda cada mudança.
import * as SecureStore from 'expo-secure-store';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { aplicarCores } from '@/theme';
import { ouvirEcras, redesenharEcras, versaoDosEcras } from './ecras';
import { definirLingua, linguaDe } from './i18n-core';
import { ficaEscuro, lerAspeto, lerLingua, type Aspeto, type EscolhaDeLingua } from './preferencias-core';

const ASPETO = 'rj.aspeto';
const LINGUA = 'rj.lingua';

function ler(chave: string): string | null {
  try { return SecureStore.getItem(chave); } catch { return null; }
}
/** Se o telemóvel não deixar guardar, a escolha vale até fechar a app. */
function guardar(chave: string, valor: string): void {
  SecureStore.setItemAsync(chave, valor).catch(() => undefined);
}
function linguasDoTelemovel(): string[] {
  try { return getLocales().map((l) => l.languageTag || l.languageCode || ''); } catch { return []; }
}

let aspeto = lerAspeto(ler(ASPETO));
let lingua = lerLingua(ler(LINGUA));
let escuro = false;

const aplicarAspeto = () => {
  escuro = ficaEscuro(aspeto, Appearance.getColorScheme() === 'dark');
  aplicarCores(escuro);
};
const aplicarLingua = () => definirLingua(lingua === 'telemovel' ? linguaDe(linguasDoTelemovel()) : lingua);
/** O teclado, os avisos e os interruptores do sistema seguem a escolha. */
const avisarSistema = () => Appearance.setColorScheme(aspeto === 'telemovel' ? 'unspecified' : aspeto === 'escuro' ? 'dark' : 'light');

if (aspeto !== 'telemovel') avisarSistema();
aplicarAspeto();
aplicarLingua();
Appearance.addChangeListener(() => {
  const antes = escuro;
  aplicarAspeto();
  if (antes !== escuro) redesenharEcras();
});

export const aspetoEscolhido = () => aspeto;
export const linguaEscolhida = () => lingua;
export const eEscuro = () => escuro;

export function escolherAspeto(novo: Aspeto): void {
  aspeto = novo;
  guardar(ASPETO, novo);
  avisarSistema();
  aplicarAspeto();
  redesenharEcras();
}
export function escolherLingua(nova: EscolhaDeLingua): void {
  lingua = nova;
  guardar(LINGUA, nova);
  aplicarLingua();
  redesenharEcras();
}

/** Todos os ecrãs chamam isto: voltam a desenhar-se quando muda o aspeto, a língua ou a conta de demonstração. */
export const useAparencia = () => useSyncExternalStore(ouvirEcras, versaoDosEcras, versaoDosEcras);
