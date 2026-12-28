import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput } from 'react-native';

import { Botao, CabecalhoVoltar, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, fonte, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('reportar');

/** O mesmo pedido do «Reportar um erro» do site: chega ao separador «Bugs» da administração, com prazo e email de confirmação. */
export default function Reportar() {
  useAparencia();
  const api = useApi();
  const { ecra } = useLocalSearchParams<{ ecra?: string }>(); // vindo do ecrã de erro: o que falhou
  const [texto, setTexto] = useState('');
  const [aEnviar, setAEnviar] = useState(false);
  const [feito, setFeito] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const rotulo = t('O que aconteceu? Diga em que ecrã estava e o que esperava.', 'What happened? Tell us which screen you were on and what you expected.', '¿Qué ha pasado? Diga en qué pantalla estaba y qué esperaba.');

  const enviar = async () => {
    if (texto.trim().length < 10) { setErro(t('Descreva o erro (pelo menos 10 caracteres).', 'Describe the problem (at least 10 characters).', 'Describa el error (al menos 10 caracteres).')); return; }
    setAEnviar(true); setErro(null);
    try {
      await api('/incidents', { method: 'POST', body: JSON.stringify({ description: texto.trim(), pageUrl: `app ${Platform.OS}${ecra ? ` ${ecra}` : ''}` }) });
      setFeito(true);
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível enviar. Tente outra vez.', 'Could not send. Try again.', 'No se pudo enviar. Inténtelo de nuevo.')));
    } finally { setAEnviar(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CabecalhoVoltar titulo={t('Reportar um erro', 'Report a problem', 'Informar de un error')} rotuloVoltar={t('Voltar', 'Back', 'Volver')} onVoltar={() => router.back()} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md }} keyboardShouldPersistTaps="handled">
        {feito ? (<>
          <Text accessibilityLiveRegion="polite" style={{ lineHeight: 23 }}>{t('Recebemos o seu reporte. Enviámos um email com o prazo de resposta.', 'We received your report. We sent you an email with the response time.', 'Hemos recibido su aviso. Le hemos enviado un email con el plazo de respuesta.')}</Text>
          <Botao titulo={t('Voltar', 'Back', 'Volver')} onPress={() => router.back()} />
        </>) : (<>
          <Text accessibilityElementsHidden style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{rotulo}</Text>
          <TextInput accessibilityLabel={rotulo} value={texto} onChangeText={setTexto} multiline maxLength={5000}
            style={{ minHeight: 140, textAlignVertical: 'top', borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }} />
          {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
          <Botao titulo={t('Enviar', 'Send', 'Enviar')} onPress={enviar} aCarregar={aEnviar} />
        </>)}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
