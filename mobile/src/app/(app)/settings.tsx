import { useClerk, useUser } from '@clerk/expo';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Alert, Image, Linking, Platform, ScrollView, View } from 'react-native';

import { Linha, Seccao } from '@/components/lista';
import { Notificacoes } from '@/components/notificacoes';
import { BotaoSofia } from '@/components/sofia';
import { Botao, Cabecalho, Campo, Cartao, Pilula, Text, TextoErro } from '@/components/ui';
import { SITE_URL, useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { nomePlano, semPlano } from '@/lib/plans';
import { desligarNotificacoes } from '@/lib/push';
import { foraDoPlano, type Uso } from '@/lib/social';
import { colors, espaco, fundoPerigo } from '@/theme';
import { demoAtual } from '@/lib/demo';
import { aspetoEscolhido, escolherAspeto, escolherLingua, linguaEscolhida, useAparencia } from '@/lib/preferencias';
import { NOME_LINGUA } from '@/lib/preferencias-core';
import { iniciais, t } from '@/lib/i18n';
import { useErro } from '@/lib/use-erro';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('settings');

/** O contacto dos Termos e da Política de Privacidade. */
const EMAIL_EQUIPA = 'geral@responderja.pt';

type Conta = { role?: string; planId: string; status: string; creditsRemaining: number; creditsTotal: number };

/** Linha de uma lista com marca «•» (o leitor de ecrã lê só o texto). */
function Item({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: espaco.sm }}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 14, color: colors.textoSecundario }}>•</Text>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: colors.textoSecundario }}>{children}</Text>
    </View>
  );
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
  const [uso, setUso] = useState<Uso | null>(null);
  const [erroLigacao, setErroLigacao, vezErroLigacao] = useErro();

  // Ao sair, este telemóvel deixa de receber as notificações desta conta.
  const sair = async () => { await desligarNotificacoes(api); await signOut(); };

  useFocusEffect(useCallback(() => {
    api<Conta>('/billing/me').then(setConta).catch(() => setConta(null));
    api<Uso>('/social/usage').then(setUso).catch(() => setUso(null));
  }, [api]));

  const respostas = conta ? (conta.creditsTotal === -1 ? t('ilimitadas', 'unlimited', 'ilimitadas') : `${conta.creditsRemaining} ${t('de', 'of', 'de')} ${conta.creditsTotal}`) : '—';

  const geracoes = !uso ? '—' : uso.limit === -1 ? t('ilimitadas', 'unlimited', 'ilimitadas') : foraDoPlano(uso) ? t('não incluídas', 'not included', 'no incluidas') : `${uso.remaining} ${t('de', 'of', 'de')} ${uso.limit}`;
  const abrirNoSite = (pagina: string) => { WebBrowser.openBrowserAsync(`${SITE_URL}/${pagina}`); };
  const abrirFora = (url: string) => {
    setErroLigacao(null);
    Linking.openURL(url).catch(() => setErroLigacao(url.startsWith('mailto:')
      ? t(`Este telemóvel não tem uma app de email. Escreva para ${EMAIL_EQUIPA}.`, `This phone has no email app. Write to ${EMAIL_EQUIPA}.`, `Este móvil no tiene una app de email. Escriba a ${EMAIL_EQUIPA}.`)
      : t('Não foi possível abrir a página.', 'Could not open the page.', 'No se pudo abrir la página.')));
  };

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
      <Cabecalho titulo={t('Definições', 'Settings', 'Ajustes')} acao={<BotaoSofia />} />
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
          {semPlano(conta?.role) ? null : <Linha titulo={t('Respostas restantes', 'Replies left', 'Respuestas restantes')} valor={respostas} />}
          {semPlano(conta?.role) ? null : <Linha ultima titulo={t('Gerações para redes sociais', 'Social media generations', 'Generaciones para redes sociales')} valor={geracoes} />}
        </Cartao>
        {/* A Apple não deixa mandar comprar fora da app (regra 3.1.1). */}
        {Platform.OS === 'ios' ? null : (
        <Text style={{ fontSize: 13, color: colors.textoSecundario }}>
          {t('Os planos escolhem-se e mudam-se no site responderja.pt, no computador. A app não faz pagamentos.', 'Plans are chosen and changed on responderja.pt, on a computer. The app does not take payments.', 'Los planes se eligen y cambian en responderja.pt, en el ordenador. La app no hace pagos.')}
        </Text>
        )}

        <Seccao titulo={t('Negócio', 'Business', 'Negocio')} />
        <Cartao style={{ paddingVertical: 2 }}>
          <Linha ultima icone={{ ios: 'building.2.fill', android: 'storefront' }} titulo={t('Perfil do negócio', 'Business profile', 'Perfil del negocio')} detalhe={t('Nome, tom e instruções para a IA', 'Name, tone and instructions for the AI', 'Nombre, tono e instrucciones para la IA')} onPress={() => router.push('/negocio')} />
        </Cartao>

        {/* Numa conta de demonstração, os avisos e apagar a conta seriam os da conta de administração. */}
        {demo ? null : (<>
        <Notificacoes canal="avaliacoes" titulo={t('Avaliações novas', 'New reviews', 'Reseñas nuevas')} detalhe={t('Das 8h às 22h', 'From 8 am to 10 pm', 'De 8 a 22 h')} />
        </>)}

        <Seccao titulo={t('Ajuda', 'Help', 'Ayuda')} />
        <Cartao style={{ paddingVertical: 2 }}>
          <Linha icone={{ ios: 'sparkles', android: 'auto_awesome' }} titulo={t('Falar com a Sofia', 'Talk to Sofia', 'Hablar con Sofia')} onPress={() => router.push('/sofia')} />
          <Linha icone={{ ios: 'graduationcap.fill', android: 'school' }} titulo={t('Ver o guia outra vez', 'See the guide again', 'Ver la guía otra vez')} onPress={() => router.push('/guia')} />
          <Linha icone={{ ios: 'envelope.fill', android: 'mail' }} titulo={t('Escrever à equipa', 'Write to the team', 'Escribir al equipo')} detalhe={`${EMAIL_EQUIPA} · ${t('1 dia útil', '1 working day', '1 día laborable')}`} ultima={!!demo} onPress={() => abrirFora(`mailto:${EMAIL_EQUIPA}`)} />
          {demo ? null : <Linha icone={{ ios: 'ladybug.fill', android: 'bug_report' }} titulo={t('Reportar um erro', 'Report a problem', 'Informar de un error')} ultima onPress={() => router.push('/reportar')} />}
        </Cartao>

        <Seccao titulo={t('Documentos', 'Documents', 'Documentos')} />
        <Cartao style={{ paddingVertical: 2 }}>
          <Linha titulo={t('Termos e Condições', 'Terms and Conditions', 'Términos y Condiciones')} onPress={() => abrirNoSite('terms')} />
          <Linha titulo={t('Política de Privacidade', 'Privacy Policy', 'Política de Privacidad')} onPress={() => abrirNoSite('privacy')} />
          <Linha titulo="Cookies" onPress={() => abrirNoSite('cookies')} />
          <Linha titulo={t('Acessibilidade', 'Accessibility', 'Accesibilidad')} onPress={() => abrirNoSite('acessibilidade')} />
          <Linha fora ultima titulo={t('Livro de Reclamações', 'Complaints Book (Livro de Reclamações)', 'Libro de Reclamaciones')} onPress={() => abrirFora('https://www.livroreclamacoes.pt/')} />
        </Cartao>

        <Seccao titulo={t('Siga a Amplia', 'Follow Amplia', 'Siga a Amplia')} />
        <View style={{ flexDirection: 'row', gap: espaco.md }}>
          <Botao titulo="Instagram" variante="contorno" style={{ flex: 1 }} onPress={() => abrirFora('https://www.instagram.com/ampliasolutions/')} />
          <Botao titulo="LinkedIn" variante="contorno" style={{ flex: 1 }} onPress={() => abrirFora('https://www.linkedin.com/company/ampliasolutions')} />
        </View>
        {erroLigacao ? <TextoErro vez={vezErroLigacao}>{erroLigacao}</TextoErro> : null}

        {demo ? null : (<>
        <Seccao titulo={t('Privacidade e dados', 'Privacy and data', 'Privacidad y datos')} />
        {!apagar ? (
          <Cartao style={{ paddingVertical: 2 }}><Linha titulo={t('Apagar a minha conta', 'Delete my account', 'Eliminar mi cuenta')} perigo ultima onPress={() => setApagar(true)} /></Cartao>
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
              <Item>{t('No plano Gratuito, o mês não recomeça: até ao dia em que as respostas renovavam (30 dias no máximo), uma conta nova com o mesmo email continua o mês da anterior, com as respostas e os textos já usados. Para isso guardamos só esse dia, as respostas que restam e uma impressão digital do email, que não permite recuperá-lo.', 'On the Free plan, the month does not start over: until the day your replies were due to renew (30 days at most), a new account with the same email continues the previous one’s month, with the replies and texts already used. For this we keep only that day, the replies left and a fingerprint of the email, which cannot be turned back into it.', 'En el plan Gratuito, el mes no vuelve a empezar: hasta el día en que se renovaban las respuestas (30 días como máximo), una cuenta nueva con el mismo email continúa el mes de la anterior, con las respuestas y los textos ya usados. Para ello guardamos solo ese día, las respuestas que quedan y una huella digital del email, que no permite recuperarlo.')}</Item>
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

        <View accessible style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco.sm, paddingVertical: espaco.md }}>
          <Image accessibilityElementsHidden importantForAccessibility="no" source={require('../../../assets/images/icon.png')} style={{ width: 22, height: 22, borderRadius: 5 }} />
          <Text style={{ fontSize: 13, color: colors.textoSecundario }}>Responder Já {Constants.expoConfig?.version} · by Amplia</Text>
        </View>
      </ScrollView>
    </>
  );
}
