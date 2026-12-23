// Quem entrou: cliente ou administração. A resposta fica guardada por conta, para os clientes abrirem a app sem esperar.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

import { useApi } from './api';
import { papelDe, type Papel } from './plans';

const CHAVE = 'rj.papel';
function guardado(userId: string): Papel | null {
  try {
    const [id, papel] = (SecureStore.getItem(CHAVE) || '').split('|');
    return id === userId && (papel === 'cliente' || papel === 'administracao') ? papel : null;
  } catch { return null; }
}

/** null: ainda não se sabe (só na primeira vez de cada conta). Sem resposta do servidor, mostra a app de cliente. */
export function usePapel(userId: string | null | undefined): Papel | null {
  const api = useApi();
  const [papel, setPapel] = useState<{ de: string; valor: Papel } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    api<{ role?: string }>('/billing/me')
      .then((c) => {
        const valor = papelDe(c.role);
        SecureStore.setItemAsync(CHAVE, `${userId}|${valor}`).catch(() => undefined);
        if (ativo) setPapel({ de: userId, valor });
      })
      .catch(() => { if (ativo) setPapel({ de: userId, valor: guardado(userId) ?? 'cliente' }); });
    return () => { ativo = false; };
  }, [api, userId]);
  if (!userId) return null;
  return papel?.de === userId ? papel.valor : guardado(userId);
}
