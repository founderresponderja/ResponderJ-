import { useClerk, useUser } from '@clerk/expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';

import { Botao, Cabecalho, Campo, Cartao, Icone, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { nomePlano, semPlano } from '@/lib/plans';
import { desligarNotificacoes, ligarNotificacoes, tokenGuardado } from '@/lib/push';
import { colors, espaco, fundoPerigo } from '@/theme';
import { demoAtual } from '@/lib/demo';
import { aspetoEscolhido, escolherAspeto, escolherLingua, linguaEscolhida, useAparencia } from '@/lib/preferencias';
import { NOME_LINGUA } from '@/lib/preferencias-core';
import { iniciais, t } from '@/lib/i18n';
import { useErro } from '@/lib/use-erro';

type Conta = { role?: string; planId: string; status: string; creditsRemaining: number; creditsTotal: number };

function Linha({ titulo, valor, perigo, ultima, onPress }: { titulo: string; valor?: string; perigo?: boolean; ultima?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={valor ? `${titulo}: ${valor}` : titulo}
      onPress={onPress}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: espaco.md, minHeight: 48, alignItems: 'center', paddingVertical: 12, borderBottomWidth: ultima ? 0 : 1, borderColor: colors.linha }}>
      <Text style={perigo ? { color: colors.perigo } : undefined}>{titulo}</Text>
      {valor ? <Text style={{ color: colors.textoSecundario, flexShrink: 1, textAlign: 'right' }}>{valor}</Text> : null}
    </Pressable>
  );
}

/** Linha de uma lista com marca «•» (o leitor de ecrã lê só o texto). */
function Item({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: espaco.sm }}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 14, color: colors.textoSecundario }}>•</Text>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.textoSecundario }}>{children}</Text>
    </View>
  );
}

function Seccao({ titulo }: { titulo: string }) {
  return <Text accessibilityRole="header" style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.xs }}>{titulo}</Text>;
}

/** Uma escolha de cada vez, em pílulas. */
function Opcoes<V extends string>({ titulo, opcoes, escolhida, onEscolher }: { titulo: string; opcoes: [V, string][]; escolhida: V; onEscolher: (v: V) => void }) {
  return (
    <View style={{ gap: espaco.md }}>
      <Seccao titulo={titulo} />
      <View accessibilityRole="radiogroup" accessibilityLabel={titulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {opcoes.map(([v, rotulo]) => <Pilula key={v} rotulo={rotulo} ativa={v === escolhida} onPress={() => onEscolher(v)} />)}
      </View>
    </View>
  );
}

// Maqueta 5 (aprovada a 25/11/2026) + RJ-11.5: plano só para consulta (sem compras na app)
// e apagar a conta dentro da app (exigência da Apple e do Google).
export default function Definicoes() {
  useAparencia();
  const demo = demoAtual();
  const { signOut } = useClerk();
  const { user } = useUser();
  const api = useApi();
  const [conta, setConta] = useState<Conta | null>(null);
  const [apagar, setApagar] = useState(false);
  const [confirmacao, setConfirmacao] = useState('');
  const [aApagar, setAApagar] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const email = user?.primaryEmailAddress?.emailAddress || '';
  const [notificacoes, setNotificacoes] = useState(false);
  const [aMudarNotif, setAMudarNotif] = useState(false);
  const [erroNotif, setErroNotif, vezErroNotif] = useErro();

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
      setErroNotif(textoDoErro(e, t('Não foi possível ligar as notificações neste telemóvel.', 'Could not turn on notifications on this phone.', 'No se pudieron activar las notificaciones en este móvil.')));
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
            setErro(textoDoErro(e, t('Não foi possível apagar a conta.', 'Could not delete the account.', 'No se pudo eliminar la cuenta.')));
          } finally { setAApagar(false); }
        },
      },
    ]);
  };

  return (
    <>
      <Cabecalho titulo={t('Definições', 'Settings', 'Ajustes')} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xl }} keyboardShouldPersistTaps="handled">
        <Cartao style={{ gap: espaco.md }}>
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.iniciais, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.iniciaisTexto }}>{iniciais(user?.fullName, email)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              {user?.fullName ? <Text style={{ fontSize: 17 }}>{user.fullName}</Text> : null}
              <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{email}</Text>
            </View>
          </View>
          <Botao titulo={t('Terminar sessão', 'Sign out', 'Cerrar sesión')} variante="contorno" icone={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }} onPress={sair} />
        </Cartao>

        <Opcoes titulo={t('Aspeto', 'Appearance', 'Aspecto')} escolhida={aspetoEscolhido()} onEscolher={escolherAspeto}
          opcoes={[['telemovel', t('Como o telemóvel', 'Same as phone', 'Como el móvil')], ['claro', t('Claro', 'Light', 'Claro')], ['escuro', t('Escuro', 'Dark', 'Oscuro')]]} />
        <Opcoes titulo={t('Língua', 'Language', 'Idioma')} escolhida={linguaEscolhida()} onEscolher={escolherLingua}
          opcoes={[['telemovel', t('Como o telemóvel', 'Same as phone', 'Como el móvil')], ['pt', NOME_LINGUA.pt], ['en', NOME_LINGUA.en], ['es', NOME_LINGUA.es]]} />

        <Seccao titulo={t('Plano', 'Plan', 'Plan')} />
        <Cartao style={{ paddingVertical: 2 }}>
          <Linha titulo={t('Plano atual', 'Current plan', 'Plan actual')} ultima={semPlano(conta?.role)} valor={!conta ? '—' : semPlano(conta.role) ? t('Conta de administração', 'Administration account', 'Cuenta de administración') : nomePlano(conta.planId)} />
          {semPlano(conta?.role) ? null : <Linha ultima titulo={t('Respostas restantes', 'Replies left', 'Respuestas restantes')} valor={respostas} />}
        </Cartao>
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
          {t('Os planos escolhem-se e mudam-se no site responderja.pt, no computador. A app não faz pagamentos.', 'Plans are chosen and changed on responderja.pt, on a computer. The app does not take payments.', 'Los planes se eligen y cambian en responderja.pt, en el ordenador. La app no hace pagos.')}
        </Text>

        {/* Numa conta de demonstração, os avisos e apagar a conta seriam os da conta de administração. */}
        {demo ? null : (<>
        <Seccao titulo={t('Notificações', 'Notifications', 'Notificaciones')} />
        <Cartao style={{ paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <Icone nome={{ ios: 'bell.fill', android: 'notifications' }} cor={colors.marca} />
          <View style={{ flex: 1 }}>
            <Text>{t('Avaliações novas', 'New reviews', 'Reseñas nuevas')}</Text>
            <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Das 8h às 22h', 'From 8 am to 10 pm', 'De 8 a 22 h')}</Text>
          </View>
          <Switch
            accessibilityLabel={t('Notificações de avaliações novas, das 8h às 22h', 'New review notifications, from 8 am to 10 pm', 'Notificaciones de reseñas nuevas, de 8 a 22 h')}
            value={notificacoes}
            disabled={aMudarNotif}
            onValueChange={mudarNotificacoes}
            trackColor={{ true: colors.bordaMarca, false: colors.linha }}
          />
        </Cartao>
        {erroNotif ? <TextoErro vez={vezErroNotif}>{erroNotif}</TextoErro> : null}

        <Seccao titulo={t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')} />
        {!apagar ? (
          <Linha titulo={t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')} perigo onPress={() => setApagar(true)} />
        ) : (
          <Cartao style={{ gap: espaco.md }}>
            {/* RJ-11.5 (maqueta aprovada a 15/12/2026): o que acontece ao apagar, com os mesmos textos da
                web (components/PrivacyDataPage.tsx, #148). tests/app-apagar-conta-avisos.test.ts compara-os. */}
            <View style={{ gap: espaco.sm }}>
              <Text style={{ color: colors.texto }}>{t('Isto apaga de forma definitiva a conta e todos os dados associados. Não é possível desfazer.', 'This permanently deletes the account and all related data. It cannot be undone.', 'Esto elimina de forma definitiva la cuenta y todos los datos asociados. No se puede deshacer.')}</Text>
              <Item>{t('A subscrição é cancelada de imediato, sem mais cobranças. As faturas já emitidas ficam com o Stripe, que é obrigado por lei a guardá-las.', 'The subscription is cancelled immediately, with no further charges. Invoices already issued stay with Stripe, which is required by law to keep them.', 'La suscripción se cancela de inmediato, sin más cobros. Las facturas ya emitidas quedan en Stripe, que está obligado por ley a guardarlas.')}</Item>
              <Item>{t('As respostas já publicadas no Google ou no Facebook continuam lá; pode apagá-las antes, na Caixa de entrada.', 'Replies already published on Google or Facebook stay there; you can delete them first, in the Inbox.', 'Las respuestas ya publicadas en Google o Facebook siguen allí; puede borrarlas antes, en la Bandeja de entrada.')}</Item>
              <Item>{t('Se for dono de uma agência, a agência e o acesso dos membros da equipa também são apagados.', 'If you own an agency, the agency and the team members’ access are deleted too.', 'Si es propietario de una agencia, la agencia y el acceso de los miembros del equipo también se eliminan.')}</Item>
              <Item>{t('As fotos e os vídeos das Redes sociais, enviados ou criados com IA, deixam de estar acessíveis pela conta e são apagados automaticamente ao fim de 30 dias, contados desde que foram enviados ou criados.', 'Social media photos and videos, uploaded or created with AI, stop being accessible through the account and are deleted automatically after 30 days, counted from when they were uploaded or created.', 'Las fotos y los vídeos de Redes sociales, enviados o creados con IA, dejan de estar accesibles desde la cuenta y se eliminan automáticamente al cabo de 30 días, contados desde que se enviaron o crearon.')}</Item>
            </View>
            <Text>{t('Para confirmar, escreva o email da conta.', 'To confirm, type the account email.', 'Para confirmar, escriba el email de la cuenta.')}</Text>
            <Campo rotulo={t('Email da conta', 'Account email', 'Email de la cuenta')} value={confirmacao} onChangeText={setConfirmacao} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder={email} />
            {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
            <View style={{ gap: espaco.sm }}>
              <Botao titulo={t('Apagar a conta', 'Delete account', 'Eliminar la cuenta')} onPress={confirmarApagar} aCarregar={aApagar} style={{ backgroundColor: fundoPerigo }} />
              <Botao titulo={t('Cancelar', 'Cancel', 'Cancelar')} variante="contorno" onPress={() => { setApagar(false); setConfirmacao(''); setErro(null); }} />
            </View>
          </Cartao>
        )}
        </>)}
      </ScrollView>
    </>
  );
}
