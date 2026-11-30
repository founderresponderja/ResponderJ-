import { useClerk, useUser } from '@clerk/expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';

import { Botao, Cabecalho, Campo, Cartao, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import { nomePlano } from '@/lib/plans';
import { desligarNotificacoes, ligarNotificacoes, tokenGuardado } from '@/lib/push';
import { colors, espaco } from '@/theme';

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

  useEffect(() => { tokenGuardado().then((t) => setNotificacoes(!!t)).catch(() => undefined); }, []);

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
      setErroNotif(e instanceof Error ? e.message : 'Não foi possível mudar as notificações.');
    } finally { setAMudarNotif(false); }
  };

  // Ao sair, este telemóvel deixa de receber as notificações desta conta.
  const sair = async () => { await desligarNotificacoes(api); await signOut(); };

  useFocusEffect(useCallback(() => {
    api<Conta>('/billing/me').then(setConta).catch(() => setConta(null));
  }, [api]));

  const respostas = conta ? (conta.creditsTotal === -1 ? 'ilimitadas' : `${conta.creditsRemaining} de ${conta.creditsTotal}`) : '—';

  const confirmarApagar = () => {
    Alert.alert('Apagar a conta?', 'A conta, as avaliações e as respostas são apagadas e não podem ser recuperadas. Uma subscrição ativa é cancelada.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar', style: 'destructive',
        onPress: async () => {
          setAApagar(true); setErro(null);
          try {
            await api('/account/delete', { method: 'POST', body: JSON.stringify({ confirmEmail: confirmacao.trim() }) });
            await desligarNotificacoes(api).catch(() => undefined);
            await signOut();
          } catch (e) {
            setErro(e instanceof Error ? e.message : 'Não foi possível apagar a conta.');
          } finally { setAApagar(false); }
        },
      },
    ]);
  };

  return (
    <>
      <Cabecalho titulo="Definições" subtitulo={email} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ paddingHorizontal: espaco.lg, paddingBottom: espaco.xl }} keyboardShouldPersistTaps="handled">
        <Seccao titulo="Plano" />
        <Linha titulo="Plano atual" valor={conta ? nomePlano(conta.planId) : '—'} />
        <Linha titulo="Respostas este mês" valor={respostas} />
        <Text style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.sm }}>
          Os planos escolhem-se e mudam-se no site responderja.pt, no computador. A app não faz pagamentos.
        </Text>

        <Seccao titulo="Notificações" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, borderBottomWidth: 1, borderColor: colors.linha }}>
          <Text style={{ flex: 1 }}>Novas avaliações</Text>
          <Switch
            accessibilityLabel="Notificações de novas avaliações"
            value={notificacoes}
            disabled={aMudarNotif}
            onValueChange={mudarNotificacoes}
            trackColor={{ true: colors.marca, false: colors.linha }}
          />
        </View>
        <Text style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.sm }}>
          Uma notificação por dia, depois da sincronização, quando chegam avaliações por responder.
        </Text>
        {erroNotif ? <Text style={{ color: colors.perigo, marginTop: espaco.sm }} accessibilityRole="alert">{erroNotif}</Text> : null}

        <Seccao titulo="Conta" />
        <Linha titulo="Email" valor={email} />
        <Linha titulo="Terminar sessão" onPress={sair} />

        <Seccao titulo="Privacidade e dados" />
        {!apagar ? (
          <Linha titulo="Apagar a minha conta" perigo onPress={() => setApagar(true)} />
        ) : (
          <Cartao style={{ gap: espaco.md, marginTop: espaco.sm }}>
            <Text>Para confirmar, escreva o email da conta.</Text>
            <Campo rotulo="Email da conta" value={confirmacao} onChangeText={setConfirmacao} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder={email} />
            {erro ? <Text style={{ color: colors.perigo }} accessibilityRole="alert">{erro}</Text> : null}
            <View style={{ gap: espaco.sm }}>
              <Botao titulo="Apagar a conta" onPress={confirmarApagar} aCarregar={aApagar} style={{ backgroundColor: colors.perigo }} />
              <Botao titulo="Cancelar" variante="contorno" onPress={() => { setApagar(false); setConfirmacao(''); setErro(null); }} />
            </View>
          </Cartao>
        )}
      </ScrollView>
    </>
  );
}
