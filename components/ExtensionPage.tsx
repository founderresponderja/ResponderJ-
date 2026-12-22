// RJ-13.3: ligar a extensão de Chrome com uma chave pessoal.
import React, { useCallback, useEffect, useState } from 'react';
import { useT, useLang, localeOf } from '../utils/i18n';
import { Copy, KeyRound, Loader2, Puzzle, Trash2 } from 'lucide-react';
import { useAuth } from '@clerk/clerk-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { buildAuthHeaders } from '../utils/api';
import { notifyError, notifySuccess } from '../utils/notify';
import { recuperarFoco } from '../utils/teclado';

interface KeyItem { id: number; label: string | null; lastFour: string; createdAt: string; lastUsedAt: string | null }



const ExtensionPage: React.FC = () => {
  const { getToken } = useAuth();
  const t = useT();
  const locale = localeOf(useLang());
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale) : t('nunca', 'never', 'nunca'));
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = await buildAuthHeaders({ getToken });
    const res = await fetch(path, { ...init, headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || t('O pedido falhou.', 'The request failed.', 'La solicitud ha fallado.'));
    return data;
  }, [getToken]);

  const load = useCallback(async () => {
    try { setKeys((await api('/api/extension/keys')).items || []); }
    catch (e: any) { notifyError(e?.message || t('Não foi possível carregar as chaves.', 'Could not load the keys.', 'No se pudieron cargar las claves.')); }
    finally { setLoading(false); }
  }, [api]);

  useEffect(() => { load(); }, [load]);

  // aria-disabled em vez de disabled no botão: um botão desativado perde o foco do teclado.
  const create = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const data = await api('/api/extension/keys', { method: 'POST', body: JSON.stringify({ label: 'Chrome' }) });
      setNewKey(data.key);
      // A chave só aparece uma vez: o foco vai para ela, para o leitor de ecrã a ler e o Copiar ficar a seguir.
      requestAnimationFrame(() => document.getElementById('chave-nova')?.focus());
      await load();
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível criar a chave.', 'Could not create the key.', 'No se pudo crear la clave.'));
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (id: number) => {
    try {
      await api(`/api/extension/keys/${id}`, { method: 'DELETE' });
      setKeys((prev) => prev.filter((k) => k.id !== id));
      recuperarFoco('criar-chave');
      notifySuccess(t('Chave desligada.', 'Key disconnected.', 'Clave desconectada.'));
    } catch (e: any) {
      notifyError(e?.message || t('Não foi possível desligar.', 'Could not disconnect.', 'No se pudo desconectar.'));
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2"><Puzzle className="text-brand-600" aria-hidden /> {t('Extensão de Chrome', 'Chrome extension', 'Extensión de Chrome')}</h2>
        <p className="text-sm text-slate-500 mt-1">
          {t('Gere respostas sem sair do Google, do Booking ou do Tripadvisor: selecione o texto da avaliação, clique com o botão direito em "Gerar resposta com Responder Já" e insira a resposta escolhida no campo da página. Cada geração gasta 1 crédito.',
            'Generate replies without leaving Google, Booking or Tripadvisor: select the review text, right-click "Gerar resposta com Responder Já" and insert the chosen reply into the page field. Each generation uses 1 credit.',
            'Genere respuestas sin salir de Google, Booking o Tripadvisor: seleccione el texto de la reseña, haga clic con el botón derecho en "Gerar resposta com Responder Já" e inserte la respuesta elegida en el campo de la página. Cada generación gasta 1 crédito.')}
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><KeyRound size={18} aria-hidden /> {t('Chaves', 'Keys', 'Claves')}</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          {newKey && (
            <div id="chave-nova" role="group" tabIndex={-1} aria-labelledby="chave-nova-aviso" className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2 outline-none">
              <p id="chave-nova-aviso" className="font-semibold text-amber-900">{t('Copie a chave agora: não volta a ser mostrada.', 'Copy the key now: it will not be shown again.', 'Copie la clave ahora: no se volverá a mostrar.')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="px-2 py-1 rounded bg-white break-all">{newKey}</code>
                <button
                  onClick={async () => { try { await navigator.clipboard.writeText(newKey); notifySuccess(t('Chave copiada.', 'Key copied.', 'Clave copiada.')); } catch { notifyError(t('Não foi possível copiar.', 'Could not copy.', 'No se pudo copiar.')); } }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
                ><Copy size={14} aria-hidden /> {t('Copiar', 'Copy', 'Copiar')}</button>
              </div>
              <p className="text-amber-900">{t('Na extensão, cole a chave e carregue em Ligar. Não a partilhe: dá acesso aos seus créditos.', 'In the extension, paste the key and press “Ligar” (connect). Do not share it: it gives access to your credits.', 'En la extensión, pegue la clave y pulse «Ligar» (conectar). No la comparta: da acceso a sus créditos.')}</p>
            </div>
          )}
          {loading ? <p role="status"><Loader2 className="animate-spin text-slate-500" size={18} aria-hidden /><span className="sr-only">{t('A carregar…', 'Loading…', 'Cargando…')}</span></p> : keys.length === 0 ? (
            <p className="text-slate-500">{t('Ainda não tem nenhuma chave.', 'You have no keys yet.', 'Aún no tiene ninguna clave.')}</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between py-2">
                  <span>{k.label || 'Chrome'} · {t('termina em', 'ends in', 'termina en')} <code>{k.lastFour}</code> · {t('criada', 'created', 'creada')} {fmt(k.createdAt)} · {t('último uso', 'last used', 'último uso')} {fmt(k.lastUsedAt)}</span>
                  <button onClick={() => revoke(k.id)} aria-label={t(`Desligar a chave que termina em ${k.lastFour}`, `Disconnect the key ending in ${k.lastFour}`, `Desconectar la clave que termina en ${k.lastFour}`)} className="inline-flex items-center gap-1 text-red-700 dark:text-red-300 hover:underline"><Trash2 size={14} aria-hidden /> {t('Desligar', 'Disconnect', 'Desconectar')}</button>
                </li>
              ))}
            </ul>
          )}
          <button id="criar-chave" onClick={create} aria-disabled={creating} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 aria-disabled:opacity-60">
            {creating && <Loader2 size={16} className="animate-spin" />} {t('Criar chave', 'Create key', 'Crear clave')}
          </button>
        </CardContent>
      </Card>
    </div>
  );
};

export default ExtensionPage;
