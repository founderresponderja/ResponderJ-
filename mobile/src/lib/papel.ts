// Quem entrou: cliente ou administração. A resposta fica guardada por conta, para os clientes abrirem a app sem esperar.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useApi } from './api';
import { demoAtual } from './demo';
import { papelDe, type Papel } from './plans';

const CHAVE = 'rj.papel';
export function papelGuardado(userId: string): Papel | null {
  try {
    const [id, papel] = (SecureStore.getItem(CHAVE) || '').split('|');
    return id === userId && (papel === 'cliente' || papel === 'administracao') ? papel : null;
  } catch { return null; }
}

/** Sem resposta ao fim deste tempo, abre a app de cliente (o Android espera sem fim por uma ligação pendurada). */
const ESPERA_MS = 4000;

/** null: ainda não se sabe (só na primeira vez de cada conta, no máximo `ESPERA_MS`). Se a resposta chegar depois, corrige. */
export function usePapel(userId: string | null | undefined): Papel | null {
  const api = useApi();
  const [papel, setPapel] = useState<{ de: string; valor: Papel } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    let certo = false;
    const provisorio = () => { if (ativo && !certo) setPapel({ de: userId, valor: papelGuardado(userId) ?? 'cliente' }); };
    const perguntar = () => {
      if (certo || demoAtual()) return; // na demonstração o servidor responde como cliente: não é o papel desta conta
      api<{ role?: string }>('/billing/me')
        .then((c) => {
          if (!ativo) return;
          certo = true;
          const valor = papelDe(c.role);
          SecureStore.setItemAsync(CHAVE, `${userId}|${valor}`).catch(() => undefined);
          setPapel({ de: userId, valor });
        })
        .catch(provisorio);
    };
    perguntar();
    const relogio = setTimeout(provisorio, ESPERA_MS);
    // Falhou por falta de rede: volta a perguntar quando a pessoa regressa à app.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') perguntar(); });
    return () => { ativo = false; clearTimeout(relogio); sub.remove(); };
  }, [api, userId]);
  if (!userId) return null;
  return papel?.de === userId ? papel.valor : papelGuardado(userId);
}
