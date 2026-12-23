import { useAuth } from '@clerk/expo';
import * as Notifications from 'expo-notifications';
import { Redirect, router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { NativeTabs } from 'expo-router/native-tabs';

import { colors, fundoPerigo } from '@/theme';
import { AceitarTermos } from '@/components/aceitar-termos';
import { EmAdministracao } from '@/components/em-administracao';
import { bugsPorResolver, definirBugsPorResolver } from '@/lib/administracao';
import { mudarDemo } from '@/lib/conta';
import { demoAtual } from '@/lib/demo';
import { linguaAtual, t } from '@/lib/i18n';
import { papelGuardado, usePapel } from '@/lib/papel';
import { useAparencia } from '@/lib/preferencias';
import { useApi } from '@/lib/api';
import { atualizarLinguaNotificacoes } from '@/lib/push';
import { avisoDaAdministracao, destinoDaNotificacao } from '@/lib/push-destino';
import { epocaAtual } from '@/lib/epoca-conta';
import { guiaVisto, marcarGuiaVisto } from '@/lib/guia-visto';
import { definirAvisos, type Aviso } from '@/lib/sofia';
import { useTermos } from '@/lib/termos';

export default function AppLayout() {
  useAparencia();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const api = useApi();
  const papel = usePapel(userId);
  const demo = demoAtual();
  const admin = papel === 'administracao' && !demo;
  const { estado: termos, confirmado, respondeu, aceitar } = useTermos(papel === 'cliente' && !demo ? userId ?? null : null);

  // As notificações chegam na língua da app: ao abrir, e quando a língua muda, volta a enviá-la.
  useEffect(() => {
    if (isSignedIn) atualizarLinguaNotificacoes(api);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, linguaAtual()]);

  const [destino, setDestino] = useState<string | null>(null);
  // RJ-11.4: tocar numa notificação abre a avaliação (uma) ou a Caixa de entrada (várias),
  // também com a app fechada. A última resposta é limpa depois de usada: sem isso, voltar a
  // entrar na conta reabria a mesma avaliação.
  useEffect(() => {
    if (!isSignedIn) return;
    const abrir = (r: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse();
      const dados = r.notification.request.content.data;
      if (avisoDaAdministracao(dados) && demoAtual()) mudarDemo(null); // os separadores «Saúde» e «Bugs» não existem na demonstração
      setDestino(destinoDaNotificacao(dados));
    };
    const ultima = Notifications.getLastNotificationResponse();
    if (ultima) abrir(ultima);
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [isSignedIn]);

  // Só depois de saber quem entrou e de os Termos estarem aceites: a avaliação abre-se por cima deste ecrã e passava à frente.
  const pronto = !!isSignedIn && !!papel && confirmado && termos.a === 'aceites';
  useEffect(() => {
    if (!destino || !pronto) return;
    setDestino(null);
    router.navigate(destino as Href);
  }, [destino, pronto]);
  // O guia abre-se sozinho uma vez por conta, só a clientes e só depois dos Termos. Quem veio por uma notificação vê-o na vez seguinte.
  // Só com respostas verdadeiras do servidor: por falta de tempo, «cliente» e «Termos aceites» podem ser suposições.
  const cliente = pronto && respondeu && papel === 'cliente' && !demo && !!userId && papelGuardado(userId) === 'cliente';
  useEffect(() => {
    if (!cliente || !userId || destino || router.canDismiss() || guiaVisto(userId)) return;
    marcarGuiaVisto(userId);
    router.push('/guia');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente, userId]);
  // Os Termos mudaram com uma avaliação ou um post aberto: fecha-os, para se ver o pedido.
  const pedir = termos.a === 'pedir';
  useEffect(() => { if (pedir && router.canDismiss()) router.dismissAll(); }, [pedir]);

  // Quantos bugs faltam, para o número no separador: ao abrir e ao voltar à app.
  useEffect(() => {
    if (!admin) return;
    const contar = () => api<unknown[]>('/backoffice/incidents?status=active').then((l) => definirBugsPorResolver(l.length)).catch(() => undefined);
    contar();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') contar(); });
    return () => sub.remove();
  }, [admin, api]);

  // Avisos da Sofia (o número na fotografia dela): ao abrir e ao voltar à app.
  const comSofia = pronto && !admin;
  const quem = demo?.userId ?? userId;
  useEffect(() => {
    if (!comSofia) return;
    const pedir = () => {
      const desde = epocaAtual();
      api<{ nudges?: Aviso[] }>('/sofia/nudges').then((r) => { if (desde === epocaAtual()) definirAvisos(r.nudges ?? []); }).catch(() => undefined);
    };
    pedir();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') pedir(); });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comSofia, quem, api, linguaAtual()]);

  if (!isLoaded) return null;
  if (!isSignedIn) return <Redirect href="/sign-in" />;

  if (!papel || termos.a === 'ver') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.fundo }}>
        <ActivityIndicator color={colors.marca} accessibilityLabel={t('A abrir a conta', 'Opening the account', 'Abriendo la cuenta')} />
      </View>
    );
  }
  if (termos.a === 'pedir') return <AceitarTermos pendentes={termos.pendentes} versoes={termos.versoes} aceitar={aceitar} />;

  const aspeto = {
    tintColor: colors.marca, iconColor: { default: colors.separador, selected: colors.marca }, indicatorColor: colors.separadorAtivo, backgroundColor: colors.cartao,
    labelStyle: { default: { color: colors.separador }, selected: { color: colors.marca } },
  };
  // A administração não tem plano nem avaliações: só vê os separadores de cliente numa conta de demonstração.
  if (admin) {
    const bugs = bugsPorResolver();
    return (
      <EmAdministracao.Provider value>
        <NativeTabs key="administracao" {...aspeto} badgeBackgroundColor={fundoPerigo} badgeTextColor="#FFFFFF">
          <NativeTabs.Trigger name="index">
            <NativeTabs.Trigger.Label>{t('Saúde', 'Health', 'Salud')}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="waveform.path.ecg" md="monitor_heart" />
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="bugs">
            <NativeTabs.Trigger.Label>{t('Bugs', 'Bugs', 'Errores')}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="ladybug.fill" md="bug_report" />
            <NativeTabs.Trigger.Badge hidden={!bugs}>{String(bugs)}</NativeTabs.Trigger.Badge>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="demonstracao">
            <NativeTabs.Trigger.Label>{t('Demonstração', 'Demo', 'Demostración')}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon sf="eye.fill" md="visibility" />
          </NativeTabs.Trigger>
        </NativeTabs>
      </EmAdministracao.Provider>
    );
  }

  return (
    <NativeTabs key={demo?.userId ?? 'conta'} {...aspeto}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{t('Caixa de entrada', 'Inbox', 'Bandeja')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray.fill" md="inbox" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="social">
        <NativeTabs.Trigger.Label>{t('Redes sociais', 'Social', 'Redes')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sparkles" md="auto_awesome" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="platforms">
        <NativeTabs.Trigger.Label>{t('Plataformas', 'Platforms', 'Plataformas')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="link" md="link" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>{t('Definições', 'Settings', 'Ajustes')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="gearshape.fill" md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
