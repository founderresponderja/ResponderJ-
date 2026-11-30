import { useClerk, useUser } from '@clerk/expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';

import { Botao, Cabecalho, Campo, Cartao, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import { nomePlano } from '@/lib/plans';
import { desligarNotificacoes, ligarNotificacoes, tokenGuardado } from '@/lib/push';
import { colors, espaco } from '@/theme';
import { t } from '@/lib/i18n';

type Conta = { planId: string; status: string; creditsRemaining: number; creditsTotal: number };

function Linha({ titulo, valor, perigo, onPress }: { titulo: string; valor?: string; perigo?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={valor ? `${titulo}: ${valor}` : titulo}
      onPress={onPress}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco.md, minHeight: 48, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.linha }}>
      <Text style={perigo ? { color: colors.perigo } : undefined}>{titulo}</Text>
      {valor ? <Text style={{ color: colors.textoSecundario, flexShrink: 1, textAlign: 'right' }}>{valor}</Text> : null}
    </Pressable>
  );
}

function Seccao({ titulo }: { titulo: string }) {
  return <Text accessibilityRole="header" style={{ fontSize: 12, color: colors.textoSecundario, marginTop: espaco.lg }}>{titulo}</Text>;
}

// Maqueta 5 (aprovada a 25/11/2026) + RJ-11.5: plano só para consulta (sem compras na app)
// e apagar a conta dentro da app (exigência da Apple e do Google).
export default function Definicoes() {
  const { signOut } = useClerk();
  const { user } = useUser();
  const api = useApi();
  const [conta, setConta] = useState<Conta | null>(null);
  const [apagar, setApagar] = useState(false);
  const [confirmacao, setConfirmacao] = useState('');
  const [aApagar, setAApagar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const email = user?.primaryEmailAddress?.emailAddress || '';
  const [notificacoes, setNotificacoes] = useState(false);
  const [aMudarNotif, setAMudarNotif] = useState(false);
  const [erroNotif, setErroNotif] = useState<string | null>(null);

  useEffect(() => { tokenGuardado().then((tok) => setNotificacoes(!!tok)).catch(() => undefined); }, []);

  const mudarNotificacoes = async (ligar: boolean) => {
    setAMudarNotif(true); setErroNotif(null);
    try {
      if (ligar) {
        const erroLigar = await ligarNotificacoes(api);
        if (erroLigar) setErroNotif(erroLigar); else setNotificacoes(true);
      } else {
        await desligarNotificacoes(api);
        setNotificacoes(false);
      }
    } catch (e) {
      setErroNotif(e instanceof Error ? e.message : t('Não foi possível mudar as notificações.', 'Could not change notifications.', 'No se pudieron cambiar las notificaciones.'));
    } finally { setAMudarNotif(false); }
  };

  // Ao sair, este telemóvel deixa de receber as notificações desta conta.
  const sair = async () => { await desligarNotificacoes(api); await signOut(); };

  useFocusEffect(useCallback(() => {
    api<Conta>('/billing/me').then(setConta).catch(() => setConta(null));
  }, [api]));

  const respostas = conta ? (conta.creditsTotal === -1 ? t('ilimitadas', 'unlimited', 'ilimitadas') : `${conta.creditsRemaining} ${t('de', 'of', 'de')} ${conta.creditsTotal}`) : '—';

  const confirmarApagar = () => {
    Alert.alert(t('Apagar a conta?', 'Delete the account?', '¿Eliminar la cuenta?'), t('A conta, as avaliações e as respostas são apagadas e não podem ser recuperadas. Uma subscrição ativa é cancelada.', 'The account, reviews and replies are deleted and cannot be recovered. An active subscription is cancelled.', 'La cuenta, las reseñas y las respuestas se eliminan y no se pueden recuperar. Una suscripción activa se cancela.'), [
      { text: t('Cancelar', 'Cancel', 'Cancelar'), style: 'cancel' },
      {
        text: t('Apagar', 'Delete', 'Eliminar'), style: 'destructive',
        onPress: async () => {
          setAApagar(true); setErro(null);
          try {
            await api('/account/delete', { method: 'POST', body: JSON.stringify({ confirmEmail: confirmacao.trim() }) });
            await desligarNotificacoes(api).catch(() => undefined);
            await signOut();
          } catch (e) {
            setErro(e instanceof Error ? e.message : t('Não foi possível apagar a conta.', 'Could not delete the account.', 'No se pudo eliminar la cuenta.'));
          } finally { setAApagar(false); }
        },
      },
    ]);
  };

  return (
    <>
      <Cabecalho titulo={t('Definições', 'Settings', 'Ajustes')} subtitulo={email} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ paddingHorizontal: espaco.lg, paddingBottom: espaco.xl }} keyboardShouldPersistTaps="handled">
        <Seccao titulo={t('Plano', 'Plan', 'Plan')} />
        <Linha titulo={t('Plano atual', 'Current plan', 'Plan actual')} valor={conta ? nomePlano(conta.planId) : '—'} />
        <Linha titulo={t('Respostas este mês', 'Replies this month', 'Respuestas este mes')} valor={respostas} />
        <Text style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.sm }}>
          {t('Os planos escolhem-se e mudam-se no site responderja.pt, no computador. A app não faz pagamentos.', 'Plans are chosen and changed on responderja.pt, on a computer. The app does not take payments.', 'Los planes se eligen y cambian en responderja.pt, en el ordenador. La app no hace pagos.')}
        </Text>

        <Seccao titulo={t('Notificações', 'Notifications', 'Notificaciones')} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderBottomWidth: 1, borderColor: colors.linha }}>
          <Text style={{ flex: 1 }}>{t('Novas avaliações', 'New reviews', 'Nuevas reseñas')}</Text>
          <Switch
            accessibilityLabel={t('Notificações de novas avaliações', 'New review notifications', 'Notificaciones de nuevas reseñas')}
            value={notificacoes}
            disabled={aMudarNotif}
            onValueChange={mudarNotificacoes}
            trackColor={{ true: colors.marca, false: colors.linha }}
          />
        </View>
        <Text style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.sm }}>
          {t('Uma notificação por dia, depois da sincronização, quando chegam avaliações por responder.', 'One notification a day, after syncing, when reviews awaiting a reply arrive.', 'Una notificación al día, tras la sincronización, cuando llegan reseñas por responder.')}
        </Text>
        {erroNotif ? <Text style={{ color: colors.perigo, marginTop: espaco.sm }} accessibilityRole="alert">{erroNotif}</Text> : null}

        <Seccao titulo={t('Conta', 'Account', 'Cuenta')} />
        <Linha titulo="Email" valor={email} />
        <Linha titulo={t('Terminar sessão', 'Sign out', 'Cerrar sesión')} onPress={sair} />

        <Seccao titulo={t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')} />
        {!apagar ? (
          <Linha titulo={t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')} perigo onPress={() => setApagar(true)} />
        ) : (
          <Cartao style={{ gap: espaco.md, marginTop: espaco.sm }}>
            <Text>{t('Para confirmar, escreva o email da conta.', 'To confirm, type the account email.', 'Para confirmar, escriba el email de la cuenta.')}</Text>
            <Campo rotulo={t('Email da conta', 'Account email', 'Email de la cuenta')} value={confirmacao} onChangeText={setConfirmacao} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder={email} />
            {erro ? <Text style={{ color: colors.perigo }} accessibilityRole="alert">{erro}</Text> : null}
            <View style={{ gap: espaco.sm }}>
              <Botao titulo={t('Apagar a conta', 'Delete account', 'Eliminar la cuenta')} onPress={confirmarApagar} aCarregar={aApagar} style={{ backgroundColor: colors.perigo }} />
              <Botao titulo={t('Cancelar', 'Cancel', 'Cancelar')} variante="contorno" onPress={() => { setApagar(false); setConfirmacao(''); setErro(null); }} />
            </View>
          </Cartao>
        )}
      </ScrollView>
    </>
  );
}
