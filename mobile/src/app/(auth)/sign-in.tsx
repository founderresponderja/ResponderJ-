import { useClerk, useSignIn, useSignUp, useSSO } from '@clerk/expo';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Botao, Campo, Icone, Text, TextoErro } from '@/components/ui';
import { SITE_URL } from '@/lib/api';
import { eCodigoDeReserva, limparCodigo, mensagemDePalavraPasse, oQueFalta } from '@/lib/entrada';
import { errorCode, mensagemDeErro } from '@/lib/errors';
import { alturaControlo, espaco, marcaEscura } from '@/theme';
import { escolherLingua, useAparencia } from '@/lib/preferencias';
import { linguaAtual, t, type Lingua } from '@/lib/i18n';
import { NOME_LINGUA } from '@/lib/preferencias-core';
import { useErro } from '@/lib/use-erro';

export { ErroDaApp as ErrorBoundary } from '@/components/ecra-de-erro';

// Um só ecrã para entrar ou criar conta (como no site): email com código, ou com palavra-passe.
// Se o email ainda não tem conta, pede uma palavra-passe (obrigatória nesta instância do Clerk) e
// confirma o email com um código. No Android também com Google; no iPhone não, porque a Apple só
// aceita o Google ao lado de «Iniciar sessão com a Apple» (decisão de 22/12/2026).
type Passo = 'email' | 'codigo' | 'palavraPasse' | 'segundoPasso' | 'criar' | 'codigoRegisto';
const COM_GOOGLE = Platform.OS !== 'ios';

export default function SignIn() {
  useAparencia();
  const insets = useSafeAreaInsets();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { startSSOFlow } = useSSO();
  const { signOut } = useClerk();

  const [passo, setPasso] = useState<Passo>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [palavraPasse, setPalavraPasse] = useState('');
  // Segundo passo: código enviado por email (telemóvel novo) ou da aplicação de autenticação.
  const [porEmail, setPorEmail] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const [aCarregar, setACarregar] = useState(false);

  async function correr(acao: () => Promise<void>, mensagem = mensagemDeErro) {
    setErro(null);
    setACarregar(true);
    try {
      await acao();
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setACarregar(false);
    }
  }

  /** Abre a sessão. O Clerk pode ainda pedir algo à conta que a app não sabe mostrar (ex.: mudar uma palavra-passe que apareceu numa fuga de dados): a sessão ficava presa neste ecrã, sem aviso. */
  const abrirSessao = async (abrir: (opcoes: NonNullable<Parameters<typeof signIn.finalize>[0]>) => Promise<{ error: unknown } | void>) => {
    let porCompletar = false;
    const resultado = await abrir({ navigate: ({ session }) => { porCompletar = !!session?.currentTask; } });
    if (resultado?.error) throw resultado.error;
    if (!porCompletar) return;
    await signOut();
    irPara('email');
    setErro(t('Falta um passo na sua conta. Entre em responderja.pt, conclua o que lá é pedido e volte à app.', 'Your account is missing a step. Sign in at responderja.pt, complete what it asks and come back to the app.', 'Falta un paso en su cuenta. Entre en responderja.pt, complete lo que se le pide y vuelva a la app.'));
  };

  const entrarComGoogle = () =>
    correr(async () => {
      const { createdSessionId, setActive, signIn: entrada } = await startSSOFlow({
        strategy: 'oauth_google',
        // Mostra sempre a escolha de conta: sem isto, o Google entrava com a última usada no navegador do telemóvel.
        oidcPrompt: 'select_account',
        // Endereço de regresso autorizado no Clerk (Native applications → redirect URLs).
        redirectUrl: AuthSession.makeRedirectUri({ scheme: 'responderja', path: 'sso-callback' }),
      });
      if (createdSessionId && setActive) {
        await abrirSessao((opcoes) => setActive({ session: createdSessionId, ...opcoes }));
      } else if (entrada?.status === 'needs_second_factor') {
        setErro(t('A sua conta pede um segundo passo. Entre com o email.', 'Your account needs a second step. Sign in with your email.', 'Su cuenta pide un segundo paso. Entre con el email.'));
      } else {
        // Janela fechada ou login não concluído: dizer em vez de ficar calado.
        setErro(t('O login com Google não foi concluído. Tente outra vez ou use o email.', 'Google sign-in was not completed. Try again or use your email.', 'El inicio de sesión con Google no se completó. Inténtelo de nuevo o use el email.'));
      }
    });

  /** Depois de cada passo certo: ou já entrou, ou o Clerk pede mais um código. */
  const concluirEntrada = async () => {
    const falta = oQueFalta(signIn.status, signIn.supportedSecondFactors);
    if (falta === 'nada') return abrirSessao((opcoes) => signIn.finalize(opcoes));
    if (falta === 'site') {
      setErro(t('A sua conta pede um passo extra. Entre pelo site para o concluir.', 'Your account needs an extra step. Sign in on the website to complete it.', 'Su cuenta pide un paso extra. Entre por la web para completarlo.'));
      return;
    }
    if (falta === 'codigoEmail') {
      const { error } = await signIn.mfa.sendEmailCode();
      if (error) throw error;
    }
    setPorEmail(falta === 'codigoEmail');
    setDescansa(false);
    setCodigo('');
    setPasso('segundoPasso');
  };

  const emailEscrito = () => {
    if (email.trim().includes('@')) return email.trim();
    setErro(t('Escreva o seu email.', 'Type your email.', 'Escriba su email.'));
    return null;
  };

  const enviarCodigo = () =>
    correr(async () => {
      const emailLimpo = emailEscrito();
      if (!emailLimpo) return;
      const { error } = await signIn.emailCode.sendCode({ emailAddress: emailLimpo });
      if (error) {
        if (errorCode(error) === 'form_identifier_not_found') {
          setPasso('criar');
          return;
        }
        throw error;
      }
      setCodigo('');
      setPasso('codigo');
    });

  const confirmarCodigo = () =>
    correr(async () => {
      const { error } = await signIn.emailCode.verifyCode({ code: limparCodigo(codigo) });
      if (error) throw error;
      await concluirEntrada();
    });

  const entrarComPalavraPasse = () =>
    correr(async () => {
      const emailLimpo = emailEscrito();
      if (!emailLimpo) return;
      if (!palavraPasse) {
        setErro(t('Escreva a sua palavra-passe.', 'Type your password.', 'Escriba su contraseña.'));
        return;
      }
      const { error } = await signIn.password({ emailAddress: emailLimpo, password: palavraPasse });
      if (error) throw error;
      await concluirEntrada();
    }, mensagemDePalavraPasse);

  const confirmarSegundoPasso = () =>
    correr(async () => {
      const code = limparCodigo(codigo);
      const { error } = porEmail
        ? await signIn.mfa.verifyEmailCode({ code })
        : eCodigoDeReserva(code)
          ? await signIn.mfa.verifyBackupCode({ code })
          : await signIn.mfa.verifyTOTP({ code });
      if (error) throw error;
      await concluirEntrada();
    });

  const criarConta = () =>
    correr(async () => {
      if (palavraPasse.length < 8) {
        setErro(t('A palavra-passe tem de ter pelo menos 8 caracteres.', 'The password must have at least 8 characters.', 'La contraseña debe tener al menos 8 caracteres.'));
        return;
      }
      const { error } = await signUp.password({ emailAddress: email.trim(), password: palavraPasse });
      if (error) throw error;
      const { error: erroEnvio } = await signUp.verifications.sendEmailCode();
      if (erroEnvio) throw erroEnvio;
      setCodigo('');
      setPasso('codigoRegisto');
    });

  const confirmarRegisto = () =>
    correr(async () => {
      const { error } = await signUp.verifications.verifyEmailCode({ code: limparCodigo(codigo) });
      if (error) throw error;
      if (signUp.status === 'complete') {
        await abrirSessao((opcoes) => signUp.finalize(opcoes));
      } else {
        setErro(t('Falta um passo para criar a conta. Tente pelo site.', 'One step is missing to create the account. Try on the website.', 'Falta un paso para crear la cuenta. Inténtelo por la web.'));
      }
    });

  // Reenviar o código do passo atual. O Clerk recusa pedidos seguidos: o botão descansa 30 segundos.
  const comReenvio = passo === 'codigo' || passo === 'codigoRegisto' || (passo === 'segundoPasso' && porEmail);
  const [descansa, setDescansa] = useState(false);
  useEffect(() => {
    if (!descansa) return;
    const fim = setTimeout(() => setDescansa(false), 30_000);
    return () => clearTimeout(fim);
  }, [descansa]);
  const reenviar = () =>
    correr(async () => {
      const { error } = passo === 'codigo' ? await signIn.emailCode.sendCode({ emailAddress: email.trim() })
        : passo === 'codigoRegisto' ? await signUp.verifications.sendEmailCode() : await signIn.mfa.sendEmailCode();
      if (error) throw error;
      setCodigo('');
      setDescansa(true);
      AccessibilityInfo.announceForAccessibility(codigoEnviado());
    });

  const irPara = (novo: Passo) => {
    setDescansa(false);
    setErro(null);
    setPalavraPasse('');
    setPasso(novo);
  };

  // O que se pede em cada passo. Ao mudar de passo, o leitor de ecrã lê-o.
  const para = email.trim();
  const explicacao = {
    email: null,
    palavraPasse: null,
    codigo: t(`Enviámos um código para ${para}.`, `We sent a code to ${para}.`, `Hemos enviado un código a ${para}.`),
    segundoPasso: porEmail
      ? t(`Para confirmar que é você, enviámos um código para ${para}.`, `To confirm it is you, we sent a code to ${para}.`, `Para confirmar que es usted, hemos enviado un código a ${para}.`)
      : t('Escreva o código da sua aplicação de autenticação, ou um código de reserva.', 'Type the code from your authenticator app, or a backup code.', 'Escriba el código de su aplicación de autenticación, o un código de reserva.'),
    // No iPhone não há botão do Google: quem o usa no site podia criar aqui uma segunda conta, vazia.
    criar: COM_GOOGLE
      ? t(`Ainda não há conta com ${para}. Escolha uma palavra-passe para a criar.`, `There is no account with ${para} yet. Choose a password to create it.`, `Aún no hay cuenta con ${para}. Elija una contraseña para crearla.`)
      : t(`Ainda não há conta com ${para}. Se entra no site com o Google, use o email dessa conta. Para criar uma conta nova, escolha uma palavra-passe.`, `There is no account with ${para} yet. If you sign in to the website with Google, use that account's email. To create a new account, choose a password.`, `Aún no hay cuenta con ${para}. Si entra en la web con Google, use el email de esa cuenta. Para crear una cuenta nueva, elija una contraseña.`),
    codigoRegisto: t(`Enviámos um código para ${para} para confirmar o email.`, `We sent a code to ${para} to confirm the email.`, `Hemos enviado un código a ${para} para confirmar el email.`),
  }[passo];
  useEffect(() => {
    if (explicacao) AccessibilityInfo.announceForAccessibility(explicacao);
  }, [explicacao]);

  // Três botões, o máximo de um aviso no Android; carregar fora fecha sem mudar.
  const mudarLingua = () => Alert.alert(t('Língua', 'Language', 'Idioma'), undefined,
    (Object.keys(NOME_LINGUA) as Lingua[]).map((l) => ({ text: NOME_LINGUA[l], onPress: () => { escolherLingua(l); setErro(null); } })), { cancelable: true });

  const abrirNoSite = (pagina: string) => WebBrowser.openBrowserAsync(`${SITE_URL}/${pagina}`);

  const campoEmail = (
    <Campo
      rotulo="Email"
      rotuloClaro
      value={email}
      onChangeText={setEmail}
      placeholder={t('nome@empresa.pt', 'name@company.com', 'nombre@empresa.es')}
      autoCapitalize="none"
      autoComplete="email"
      keyboardType="email-address"
      textContentType="emailAddress"
    />
  );
  const ligacao = { color: '#9FB9BB', fontSize: 12, textDecorationLine: 'underline' } as const;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: marcaEscura }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, padding: espaco.xl, paddingTop: insets.top + espaco.sm, paddingBottom: insets.bottom + espaco.xl }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Língua', 'Language', 'Idioma')}: ${NOME_LINGUA[linguaAtual()]}`}
          onPress={mudarLingua}
          style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: espaco.sm }}>
          <Icone nome={{ ios: 'globe', android: 'language' }} cor="#FFFFFF" tamanho={20} />
          <Text style={{ color: '#FFFFFF', fontSize: 15 }}>{NOME_LINGUA[linguaAtual()]}</Text>
          <Icone nome={{ ios: 'chevron.down', android: 'expand_more' }} cor="#FFFFFF" tamanho={20} />
        </Pressable>
        <Image
          source={require('../../../assets/images/icon.png')}
          accessibilityIgnoresInvertColors
          style={{ width: 112, height: 112, borderRadius: 26, alignSelf: 'center', marginTop: espaco.md, marginBottom: espaco.lg }}
        />
        <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 26, textAlign: 'center' }}>Responder Já</Text>
        <Text style={{ color: '#C9D6D7', fontSize: 14, textAlign: 'center', marginTop: espaco.xs }}>
          {t('Responda às avaliações em segundos', 'Reply to reviews in seconds', 'Responda a las reseñas en segundos')}
        </Text>

        <View style={{ marginTop: espaco.xxl, gap: espaco.md }}>
          {explicacao ? <Text style={{ color: '#FFFFFF' }}>{explicacao}</Text> : null}
          {passo === 'email' && (
            <>
              {COM_GOOGLE && <Botao titulo={t('Continuar com Google', 'Continue with Google', 'Continuar con Google')} variante="contorno" escuro onPress={entrarComGoogle} aCarregar={aCarregar} />}
              {campoEmail}
              <Botao titulo={t('Continuar', 'Continue', 'Continuar')} variante="destaque" escuro onPress={enviarCodigo} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'palavraPasse' && (
            <>
              {campoEmail}
              <Campo
                rotulo={t('Palavra-passe', 'Password', 'Contraseña')}
                rotuloClaro
                value={palavraPasse}
                onChangeText={setPalavraPasse}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
              />
              <Botao titulo={t('Entrar', 'Sign in', 'Entrar')} variante="destaque" escuro onPress={entrarComPalavraPasse} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'segundoPasso' && (
            <>
              <Campo
                rotulo={t('Código', 'Code', 'Código')}
                rotuloClaro
                value={codigo}
                onChangeText={setCodigo}
                placeholder="123456"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType={porEmail ? 'number-pad' : 'default'}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
              />
              <Botao titulo={t('Entrar', 'Sign in', 'Entrar')} variante="destaque" escuro onPress={confirmarSegundoPasso} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'codigo' && (
            <>
              <Campo
                rotulo={t('Código', 'Code', 'Código')}
                rotuloClaro
                value={codigo}
                onChangeText={setCodigo}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
              />
              <Botao titulo={t('Entrar', 'Sign in', 'Entrar')} variante="destaque" escuro onPress={confirmarCodigo} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'criar' && (
            <>
              <Campo
                rotulo={t('Palavra-passe', 'Password', 'Contraseña')}
                rotuloClaro
                value={palavraPasse}
                onChangeText={setPalavraPasse}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />
              {/* Proteção contra robôs do Clerk (obrigatória nos registos). */}
              <View nativeID="clerk-captcha" />
              <Botao titulo={t('Criar conta', 'Create account', 'Crear cuenta')} variante="destaque" escuro onPress={criarConta} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'codigoRegisto' && (
            <>
              <Campo
                rotulo={t('Código', 'Code', 'Código')}
                rotuloClaro
                value={codigo}
                onChangeText={setCodigo}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
              />
              <Botao titulo={t('Confirmar e entrar', 'Confirm and sign in', 'Confirmar y entrar')} variante="destaque" escuro onPress={confirmarRegisto} aCarregar={aCarregar} />
            </>
          )}

          {erro ? (
            <TextoErro vez={vezErro} style={{ color: '#F7B7A8', fontSize: 14 }}>{erro}</TextoErro>
          ) : null}

          {comReenvio ? (descansa ? <Text style={{ color: '#C9D6D7', textAlign: 'center', fontSize: 14 }}>{codigoEnviado()}</Text> : (
            <Pressable accessibilityRole="button" disabled={aCarregar} onPress={reenviar} style={{ minHeight: alturaControlo, justifyContent: 'center' }}>
              <Text style={{ color: '#C9D6D7', textAlign: 'center', fontSize: 14, textDecorationLine: 'underline' }}>{t('Enviar novo código', 'Send a new code', 'Enviar un código nuevo')}</Text>
            </Pressable>
          )) : null}

          {/* Área de toque com a altura dos outros controlos (48): com só texto + 8 pt ficava em ~34 pt. */}
          {passo === 'email' ? (
            <Pressable accessibilityRole="button" disabled={aCarregar} onPress={() => irPara('palavraPasse')} style={{ minHeight: alturaControlo, justifyContent: 'center' }}>
              <Text style={{ color: '#C9D6D7', textAlign: 'center', fontSize: 14, textDecorationLine: 'underline' }}>{t('Entrar com palavra-passe', 'Sign in with a password', 'Entrar con contraseña')}</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" disabled={aCarregar} onPress={() => irPara('email')} style={{ minHeight: alturaControlo, justifyContent: 'center' }}>
              <Text style={{ color: '#C9D6D7', textAlign: 'center', fontSize: 14, textDecorationLine: passo === 'palavraPasse' ? 'underline' : 'none' }}>
                {passo === 'palavraPasse' ? t('Entrar com um código por email', 'Sign in with a code by email', 'Entrar con un código por email') : t('Usar outro email', 'Use another email', 'Usar otro email')}
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={{ color: '#9FB9BB', fontSize: 12, textAlign: 'center', marginTop: 'auto', paddingTop: espaco.xl, lineHeight: 18 }}>
          {t('Ao continuar, aceita os ', 'By continuing, you accept the Responder Já ', 'Al continuar, acepta los ')}
          <Text accessibilityRole="link" onPress={() => abrirNoSite('terms')} style={ligacao}>{t('Termos', 'Terms', 'Términos')}</Text>
          {t(' e a ', ' and ', ' y la ')}
          <Text accessibilityRole="link" onPress={() => abrirNoSite('privacy')} style={ligacao}>{t('Política de privacidade', 'Privacy Policy', 'Política de privacidad')}</Text>
          {t(' do Responder Já.', '.', ' de Responder Já.')}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const codigoEnviado = () => t('Enviámos um código novo. Use o do email mais recente.', 'We sent a new code. Use the one in the latest email.', 'Hemos enviado un código nuevo. Use el del email más reciente.');
