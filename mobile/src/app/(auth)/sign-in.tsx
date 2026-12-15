import { useSignIn, useSignUp, useSSO } from '@clerk/expo';
import * as AuthSession from 'expo-auth-session';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Botao, Campo, Text, TextoErro } from '@/components/ui';
import { errorCode, mensagemDeErro } from '@/lib/errors';
import { alturaControlo, colors, espaco } from '@/theme';
import { t } from '@/lib/i18n';
import { useErro } from '@/lib/use-erro';

// Um só ecrã para entrar ou criar conta (como no site):
// Google, ou email com código. Se o email ainda não tem conta, pede uma palavra-passe
// (obrigatória nesta instância do Clerk) e confirma o email com um código.
type Passo = 'email' | 'codigo' | 'criar' | 'codigoRegisto';

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { startSSOFlow } = useSSO();

  const [passo, setPasso] = useState<Passo>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [palavraPasse, setPalavraPasse] = useState('');
  const [erro, setErro, vezErro] = useErro();
  const [aCarregar, setACarregar] = useState(false);

  async function correr(acao: () => Promise<void>) {
    setErro(null);
    setACarregar(true);
    try {
      await acao();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setACarregar(false);
    }
  }

  const entrarComGoogle = () =>
    correr(async () => {
      const { createdSessionId, setActive } = await startSSOFlow({
        strategy: 'oauth_google',
        // Endereço de regresso autorizado no Clerk (Native applications → redirect URLs).
        redirectUrl: AuthSession.makeRedirectUri({ scheme: 'responderja', path: 'sso-callback' }),
      });
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
      } else {
        // Janela fechada ou login não concluído: dizer em vez de ficar calado.
        setErro(t('O login com Google não foi concluído. Tente outra vez ou use o email.', 'Google sign-in was not completed. Try again or use your email.', 'El inicio de sesión con Google no se completó. Inténtelo de nuevo o use el email.'));
      }
    });

  const enviarCodigo = () =>
    correr(async () => {
      const emailLimpo = email.trim();
      if (!emailLimpo.includes('@')) {
        setErro(t('Escreva o seu email.', 'Type your email.', 'Escriba su email.'));
        return;
      }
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
      const { error } = await signIn.emailCode.verifyCode({ code: codigo.trim() });
      if (error) throw error;
      if (signIn.status === 'complete') {
        const { error: erroFinal } = await signIn.finalize();
        if (erroFinal) throw erroFinal;
      } else {
        setErro(t('A sua conta pede um passo extra. Entre pelo site para o concluir.', 'Your account needs an extra step. Sign in on the website to complete it.', 'Su cuenta pide un paso extra. Entre por la web para completarlo.'));
      }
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
      const { error } = await signUp.verifications.verifyEmailCode({ code: codigo.trim() });
      if (error) throw error;
      if (signUp.status === 'complete') {
        const { error: erroFinal } = await signUp.finalize();
        if (erroFinal) throw erroFinal;
      } else {
        setErro(t('Falta um passo para criar a conta. Tente pelo site.', 'One step is missing to create the account. Try on the website.', 'Falta un paso para crear la cuenta. Inténtelo por la web.'));
      }
    });

  const voltar = () => {
    setErro(null);
    setPasso('email');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.marcaEscura }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, padding: espaco.xl, paddingTop: insets.top + espaco.xxl, paddingBottom: insets.bottom + espaco.xl }}>
        <Image
          source={require('../../../assets/images/icon.png')}
          accessibilityIgnoresInvertColors
          style={{ width: 112, height: 112, borderRadius: 26, alignSelf: 'center', marginBottom: espaco.lg }}
        />
        <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 26, textAlign: 'center' }}>Responder Já</Text>
        <Text style={{ color: '#C9D6D7', fontSize: 14, textAlign: 'center', marginTop: espaco.xs }}>
          {t('Responda às avaliações em segundos', 'Reply to reviews in seconds', 'Responda a las reseñas en segundos')}
        </Text>

        <View style={{ marginTop: espaco.xxl, gap: espaco.md }}>
          {passo === 'email' && (
            <>
              <Botao titulo={t('Continuar com Google', 'Continue with Google', 'Continuar con Google')} variante="contorno" escuro onPress={entrarComGoogle} aCarregar={aCarregar} />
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
              <Botao titulo={t('Continuar', 'Continue', 'Continuar')} variante="destaque" onPress={enviarCodigo} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'codigo' && (
            <>
              <Text style={{ color: '#FFFFFF' }}>{t(`Enviámos um código para ${email.trim()}.`, `We sent a code to ${email.trim()}.`, `Hemos enviado un código a ${email.trim()}.`)}</Text>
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
              <Botao titulo={t('Entrar', 'Sign in', 'Entrar')} variante="destaque" onPress={confirmarCodigo} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'criar' && (
            <>
              <Text style={{ color: '#FFFFFF' }}>{t(`Ainda não há conta com ${email.trim()}. Escolha uma palavra-passe para a criar.`, `There is no account with ${email.trim()} yet. Choose a password to create it.`, `Aún no hay cuenta con ${email.trim()}. Elija una contraseña para crearla.`)}</Text>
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
              <Botao titulo={t('Criar conta', 'Create account', 'Crear cuenta')} variante="destaque" onPress={criarConta} aCarregar={aCarregar} />
            </>
          )}

          {passo === 'codigoRegisto' && (
            <>
              <Text style={{ color: '#FFFFFF' }}>{t(`Enviámos um código para ${email.trim()} para confirmar o email.`, `We sent a code to ${email.trim()} to confirm the email.`, `Hemos enviado un código a ${email.trim()} para confirmar el email.`)}</Text>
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
              <Botao titulo={t('Confirmar e entrar', 'Confirm and sign in', 'Confirmar y entrar')} variante="destaque" onPress={confirmarRegisto} aCarregar={aCarregar} />
            </>
          )}

          {erro ? (
            <TextoErro vez={vezErro} style={{ color: '#F7B7A8', fontSize: 14 }}>{erro}</TextoErro>
          ) : null}

          {passo !== 'email' && (
            // Área de toque com a altura dos outros controlos (48): com só texto + 8 pt ficava em ~34 pt.
            <Pressable accessibilityRole="button" onPress={voltar} style={{ minHeight: alturaControlo, justifyContent: 'center' }}>
              <Text style={{ color: '#C9D6D7', textAlign: 'center', fontSize: 14 }}>{t('Usar outro email', 'Use another email', 'Usar otro email')}</Text>
            </Pressable>
          )}
        </View>

        <Text style={{ color: '#9FB9BB', fontSize: 12, textAlign: 'center', marginTop: 'auto', paddingTop: espaco.xl, lineHeight: 18 }}>
          {t('Ao continuar, aceita os Termos e a Política de privacidade do Responder Já.', 'By continuing, you accept the Responder Já Terms and Privacy Policy.', 'Al continuar, acepta los Términos y la Política de privacidad de Responder Já.')}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
