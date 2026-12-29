import { useAuth } from '@clerk/expo';
import Constants from 'expo-constants';
import { useCallback } from 'react';
import { Platform } from 'react-native';
import { cabecalhoDemo } from './demo';
import { ApiError, fraseDoServidor } from './errors';
import { linguaAtual } from './i18n-core';

// O servidor é o mesmo do site. Pode ser trocado em .env (EXPO_PUBLIC_API_URL) para testes.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://www.responderja.pt/api').replace(/\/$/, '');
export const SITE_URL = API_URL.replace(/\/api$/, '');

/**
 * Pedidos à API com o token do Clerk em `Authorization: Bearer …`,
 * que o `requireAuth` do servidor já aceita (server/auth.ts).
 */
export function useApi() {
  const { getToken } = useAuth();

  return useCallback(
    async <T = unknown>(path: string, init: RequestInit = {}): Promise<T> => {
      const demo = cabecalhoDemo(path); // antes de esperar: se a pessoa sair da demonstração entretanto, o pedido não passa a correr como a conta dela
      const token = await getToken();
      const res = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          // O servidor escreve as mensagens de erro na língua do telemóvel (server/i18n).
          'X-RJ-Lang': linguaAtual(),
          // A versão instalada: se lhe faltar uma correção de segurança, a Sofia avisa.
          'X-RJ-App': `${Platform.OS}/${Constants.expoConfig?.version ?? ''}`,
          ...demo,
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init.headers,
        },
      });
      const text = await res.text();
      const data = text ? safeJson(text) : null;
      if (!res.ok) throw new ApiError(res.status, fraseDoServidor(data));
      return data as T;
    },
    [getToken],
  );
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
