// Aceitar os Termos e a Política de Privacidade (maqueta 1A, aprovada a 23/12/2026). O registo é o mesmo do site
// (/api/consents, components/ConsentGate.tsx): quem, que versão e quando.
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useApi } from './api';

type Estado = { pending: string[]; versions: Record<string, string>; unavailable?: boolean };
export type Termos = { a: 'ver' } | { a: 'pedir'; pendentes: string[]; versoes: Record<string, string> } | { a: 'aceites' };

const CHAVE = 'rj.termos';
const jaAceitou = (userId: string) => { try { return SecureStore.getItem(CHAVE) === userId; } catch { return false; } };
/** Sem resposta ao fim deste tempo, a app abre: sem ligação não se bloqueia ninguém, e volta a perguntar depois. */
const ESPERA_MS = 4000;

/** `userId` nulo: não perguntar (administração e contas de demonstração). */
export function useTermos(userId: string | null): { estado: Termos; /** Já houve resposta do servidor (ou não há rede): `aceites` não é só o que ficou guardado da última vez. */ confirmado: boolean; /** Respondeu mesmo o servidor. */ respondeu: boolean; aceitar: () => Promise<void> } {
  const api = useApi();
  const [resposta, setResposta] = useState<{ de: string; estado: Termos; servidor?: boolean } | null>(null);
  const guardar = useCallback((de: string, r: Estado) => {
    if (!r.unavailable && !r.pending.length) SecureStore.setItemAsync(CHAVE, de).catch(() => undefined);
    setResposta({ de, estado: r.pending.length ? { a: 'pedir', pendentes: r.pending, versoes: r.versions } : { a: 'aceites' }, servidor: !r.unavailable });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    let certo = false;
    const abrir = () => { if (ativo && !certo) setResposta({ de: userId, estado: { a: 'aceites' } }); };
    const perguntar = () => {
      if (certo) return;
      api<Estado>('/consents/status').then((r) => { if (!ativo) return; certo = !r.unavailable; guardar(userId, r); }).catch(abrir);
    };
    perguntar();
    const relogio = setTimeout(abrir, ESPERA_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') perguntar(); });
    return () => { ativo = false; clearTimeout(relogio); sub.remove(); };
  }, [api, userId, guardar]);

  const estado: Termos = !userId ? { a: 'aceites' } : resposta?.de === userId ? resposta.estado : jaAceitou(userId) ? { a: 'aceites' } : { a: 'ver' };
  const pendentes = estado.a === 'pedir' ? estado.pendentes : null;
  const aceitar = useCallback(async () => {
    if (!userId || !pendentes) return;
    guardar(userId, { versions: {}, ...(await api<{ pending: string[] }>('/consents/accept', { method: 'POST', body: JSON.stringify({ kinds: pendentes }) })) });
  }, [api, userId, pendentes, guardar]);
  return { estado, confirmado: !userId || resposta?.de === userId, respondeu: resposta?.de === userId && !!resposta?.servidor, aceitar };
}
