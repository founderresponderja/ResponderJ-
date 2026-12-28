import { useAuth, useUser } from '@clerk/expo';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';

import { Linha, Seccao } from '@/components/lista';
import { Botao, CabecalhoVoltar, Cartao, Text, TextoErro } from '@/components/ui';
import { bugsPorResolver, definirBugsPorResolver, estadoDoBug, imagens, numeroDoBug, prazo, quando, responsavel, rotuloGravidade, textoDoEvento, tituloDoBug, type BugAberto } from '@/lib/administracao';
import { API_URL, useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, fonte, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('bug');

// Maqueta 11C (aprovada a 23/12/2026): o que se faz com o telemóvel na mão. Mudar a gravidade e ver os indicadores fica no site.
export default function BugEcra() {
  useAparencia();
  const { id } = useLocalSearchParams<{ id: string }>();
  const n = Number(id);
  const api = useApi();
  const { getToken } = useAuth();
  const { user } = useUser();
  const eu = user?.primaryEmailAddress?.emailAddress;
  const [bug, setBug] = useState<BugAberto | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [aEscrever, setAEscrever] = useState<null | 'nota' | 'resolver'>(null);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState<null | 'assign' | 'note' | 'resolve'>(null);
  const [erro, setErro, vezErro] = useErro();

  const carregar = useCallback(async () => {
    try {
      const b = await api<BugAberto>(`/backoffice/incidents/${n}`);
      if (b.attachments.length) setToken(await getToken());
      setBug(b);
    } catch (e) { setErro(textoDoErro(e, t('Não foi possível abrir este bug.', 'Could not open this bug.', 'No se pudo abrir este error.'))); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, n]);
  useEffect(() => { carregar(); }, [carregar]);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/bugs'));
  const fazer = async (acao: 'assign' | 'note' | 'resolve', corpo?: object) => {
    if (ocupado) return;
    setOcupado(acao); setErro(null);
    try {
      await api(`/backoffice/incidents/${n}/${acao}`, { method: 'POST', body: JSON.stringify(corpo ?? {}) });
      if (acao === 'resolve') definirBugsPorResolver(Math.max(0, bugsPorResolver() - 1));
      setAEscrever(null); setTexto('');
      await carregar();
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível guardar. Tente outra vez.', 'Could not save. Try again.', 'No se pudo guardar. Inténtelo de nuevo.')));
    } finally { setOcupado(null); }
  };
  const confirmarResolver = () => Alert.alert(
    t('Dar como resolvido?', 'Mark as solved?', '¿Dar por resuelto?'),
    bug?.userId ? t(`${bug.reporterEmail} recebe um email a dizer que está resolvido.`, `${bug.reporterEmail} gets an email saying it is solved.`, `${bug.reporterEmail} recibe un email que dice que está resuelto.`)
      : t('Quem reportou não é cliente: não recebe email.', 'The reporter is not a customer: no email is sent.', 'Quien informó no es cliente: no recibe email.'),
    [{ text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' }, { text: t('Dar como resolvido', 'Mark as solved', 'Dar por resuelto'), onPress: () => fazer('resolve', { resolutionNote: texto.trim() || undefined }) }],
  );
  const abrirCampo = (qual: 'nota' | 'resolver') => { setTexto(''); setErro(null); setAEscrever(qual); };
  const rotuloCampo = aEscrever === 'nota' ? t('Nota (só a equipa vê)', 'Note (only the team sees it)', 'Nota (solo la ve el equipo)') : t('O que foi feito (vai no email, facultativo)', 'What was done (goes in the email, optional)', 'Qué se ha hecho (va en el email, opcional)');
  const ultimo = responsavel(bug);
  const comigo = !!eu && ultimo?.toLowerCase() === eu.toLowerCase();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CabecalhoVoltar titulo={numeroDoBug(n)} subtitulo={bug ? `${rotuloGravidade(bug.severity)} · ${prazo(bug).texto}` : undefined} rotuloVoltar={t('Voltar aos bugs', 'Back to bugs', 'Volver a los errores')} onVoltar={voltar} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }} keyboardShouldPersistTaps="handled">
        {!bug && !erro ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A abrir o bug', 'Opening the bug', 'Abriendo el error')} /> : null}
        {bug ? (<>
          <Cartao style={{ gap: espaco.sm }}>
            <Text style={{ fontSize: 17, lineHeight: 23 }}>{tituloDoBug(bug)}</Text>
            <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{[bug.reporterEmail, quando(bug.createdAt), bug.source === 'email' ? t('por email', 'by email', 'por email') : t('pela app ou pelo site', 'from the app or website', 'desde la app o la web')].join(' · ')}</Text>
            <Text selectable style={{ lineHeight: 23 }}>{bug.description}</Text>
          </Cartao>

          {bug.attachments.length && token ? (<>
            <Seccao titulo={imagens(bug.attachments.length)} />
            {bug.attachments.map((a, i) => (
              // Só na memória: pode mostrar dados de um cliente e não deve ficar guardada no telemóvel.
              <Image key={a.id} cachePolicy="memory" contentFit="contain" accessibilityLabel={t(`Imagem ${i + 1} enviada no reporte`, `Image ${i + 1} sent in the report`, `Imagen ${i + 1} enviada en el aviso`)}
                source={{ uri: `${API_URL}/backoffice/incidents/${bug.id}/attachments/${a.id}`, headers: { Authorization: `Bearer ${token}` } }}
                style={{ width: '100%', height: 260, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao }} />
            ))}
          </>) : null}

          <Seccao titulo={t('Histórico', 'History', 'Historial')} />
          <Cartao style={{ paddingVertical: 2 }}>
            {bug.events.map((e, i) => <Linha key={e.id} ultima={i === bug.events.length - 1} titulo={textoDoEvento(e)} detalhe={quando(e.createdAt)} />)}
          </Cartao>
        </>) : null}
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {!bug && erro ? <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={() => { setErro(null); carregar(); }} /> : null}

        {bug && bug.status !== 'resolved' ? (aEscrever ? (
          <Cartao style={{ gap: espaco.md }}>
            <Text accessibilityElementsHidden style={{ fontSize: 13, color: colors.textoSecundario }}>{rotuloCampo}</Text>
            <TextInput accessibilityLabel={rotuloCampo} value={texto} onChangeText={setTexto} multiline maxLength={2000} autoFocus
              style={{ minHeight: 96, textAlignVertical: 'top', borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.fundo, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }} />
            {aEscrever === 'nota'
              ? <Botao titulo={t('Guardar nota', 'Save note', 'Guardar nota')} desativado={!texto.trim()} aCarregar={ocupado === 'note'} onPress={() => fazer('note', { note: texto.trim() })} />
              : <Botao titulo={t('Dar como resolvido', 'Mark as solved', 'Dar por resuelto')} aCarregar={ocupado === 'resolve'} onPress={confirmarResolver} />}
            <Botao titulo={t('Cancelar', 'Cancel', 'Cancelar')} variante="contorno" onPress={() => { setAEscrever(null); setTexto(''); }} />
          </Cartao>
        ) : (<>
          {ultimo ? <Text style={{ fontSize: 13, color: colors.marca }}>{estadoDoBug({ status: bug.status, assignedEmail: ultimo }, eu)}</Text> : null}
          {comigo ? null : <Botao titulo={t('Fico eu com este', "I'll take this one", 'Me quedo con este')} aCarregar={ocupado === 'assign'} onPress={() => fazer('assign')} />}
          <Botao titulo={t('Escrever nota', 'Write a note', 'Escribir nota')} variante="contorno" onPress={() => abrirCampo('nota')} />
          <Botao titulo={t('Dar como resolvido', 'Mark as solved', 'Dar por resuelto')} variante="contorno" onPress={() => abrirCampo('resolver')} />
        </>)) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
