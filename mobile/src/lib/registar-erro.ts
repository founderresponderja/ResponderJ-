import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { API_URL } from './api';

const enviados = new Set<string>();

/** Leva o erro para «Saúde» da administração, como no site (/api/client-errors). Uma vez por erro igual e sem sessão: pode falhar antes de entrar. */
export function registarErro(error: Error, ecra: string): void {
  const chave = `${ecra}|${error.message}`;
  if (enviados.has(chave) || enviados.size >= 10) return;
  enviados.add(chave);
  fetch(`${API_URL}/client-errors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'react',
      message: String(error.message || error).slice(0, 500),
      stack: String(error.stack || '').slice(0, 4000),
      path: `app ${Platform.OS} ${ecra}`,
      userAgent: `Responder Já ${Constants.expoConfig?.version ?? ''} ${Platform.OS} ${Platform.Version}`,
    }),
  }).catch(() => undefined);
}
