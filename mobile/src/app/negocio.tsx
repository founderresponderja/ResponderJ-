import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';

import { EscolherNegocio, NegociosFalharam, useNegocios } from '@/components/negocios';
import { Botao, CabecalhoVoltar, Campo, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { tomDe, type PerfilNegocio } from '@/lib/passos';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, fonte, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('negocio');

/** Os mesmos valores do site (components/BusinessProfilePage.tsx). */
const tipos = (): [string, string][] => [['restaurant', t('Restaurante', 'Restaurant', 'Restaurante')], ['hotel', t('Hotelaria', 'Hospitality', 'Hostelería')], ['retail', t('Retalho', 'Retail', 'Comercio')], ['service', t('Serviços', 'Services', 'Servicios')],
  ['health', t('Saúde', 'Health', 'Salud')], ['beauty', t('Beleza e bem-estar', 'Beauty & wellness', 'Belleza y bienestar')], ['real-estate', t('Imobiliária', 'Real estate', 'Inmobiliaria')], ['other', t('Outro', 'Other', 'Otro')]];
const tons = (): [string, string][] => [['professional', t('Profissional', 'Professional', 'Profesional')], ['friendly', t('Amigável', 'Friendly', 'Amable')], ['casual', t('Informal', 'Casual', 'Informal')], ['grateful', t('Agradecido', 'Grateful', 'Agradecido')], ['witty', t('Bem-humorado', 'Witty', 'Con humor')]];

// Maqueta 5C (aprovada a 23/12/2026): os campos do site que mudam as respostas da IA.
export default function PerfilDoNegocio() {
  useAparencia();
  const api = useApi();
  const { negocios, pronto, falhou, vez: vezNegocios, tentar } = useNegocios();
  const [negocio, setNegocio] = useState<number | null>(null);
  const [f, setF] = useState<{ nome: string; tipo: string; tom: string; instrucoes: string; palavras: string } | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [porGuardar, setPorGuardar] = useState(false);
  const [vez, setVez] = useState(0);
  const [erro, setErro, vezErro] = useErro();
  const alvo = negocio ?? (negocios.length > 1 ? negocios[0].id : null);

  useEffect(() => {
    if (!pronto) return;
    let ativo = true;
    setF(null); setErro(null); setGuardado(false); setPorGuardar(false);
    api<PerfilNegocio>(`/business-profile${alvo ? `?establishmentId=${alvo}` : ''}`)
      .then((p) => { if (ativo) setF({ nome: p?.name || '', tipo: p?.type || '', tom: tomDe(p?.brandTone), instrucoes: p?.responseGuidelines || '', palavras: (p?.keywords ?? []).join(', ') }); })
      .catch((e) => { if (ativo) setErro(textoDoErro(e, t('Não foi possível carregar o perfil do negócio.', 'Could not load the business profile.', 'No se pudo cargar el perfil del negocio.'))); });
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, pronto, alvo, vez]);

  // Trocar de cliente com alterações por guardar: pergunta antes, e nunca a meio de um pedido.
  const trocar = (id: number) => {
    if (id === alvo || aGuardar) return;
    if (!porGuardar) return setNegocio(id);
    Alert.alert(t('Mudar de negócio?', 'Change business?', '¿Cambiar de negocio?'), t('As alterações deste negócio ainda não foram guardadas.', 'The changes to this business have not been saved yet.', 'Los cambios de este negocio aún no se han guardado.'), [
      { text: t('Ficar aqui', 'Stay here', 'Quedarme aquí'), style: 'cancel' },
      { text: t('Mudar sem guardar', 'Change without saving', 'Cambiar sin guardar'), style: 'destructive', onPress: () => setNegocio(id) },
    ]);
  };
  const mudar = (m: Partial<NonNullable<typeof f>>) => { setGuardado(false); setPorGuardar(true); setF((a) => (a ? { ...a, ...m } : a)); };
  const guardar = async () => {
    if (!f) return;
    if (!f.nome.trim()) return setErro(t('Escreva o nome do negócio.', 'Enter the business name.', 'Escriba el nombre del negocio.'));
    setAGuardar(true); setErro(null);
    try {
      // O site do negócio não está neste ecrã: não se envia, para não apagar o que lá está.
      await api('/business-profile', { method: 'POST', body: JSON.stringify({ establishmentId: alvo ?? undefined, name: f.nome.trim(), type: f.tipo || null, brandTone: f.tom, responseGuidelines: f.instrucoes.trim() || null, keywords: f.palavras.split(',').map((x) => x.trim()).filter(Boolean) }) });
      setGuardado(true); setPorGuardar(false);
      AccessibilityInfo.announceForAccessibility(t('Perfil guardado.', 'Profile saved.', 'Perfil guardado.'));
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível guardar o perfil. Tente outra vez.', 'Could not save the profile. Try again.', 'No se pudo guardar el perfil. Inténtelo de nuevo.')));
    } finally { setAGuardar(false); }
  };
  const escolhas = (titulo: string, opcoes: [string, string][], atual: string, escolher: (v: string) => void) => (
    <View style={{ gap: espaco.sm }}>
      <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{titulo}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={titulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {opcoes.map(([v, r]) => <Pilula key={v} rotulo={r} ativa={v === atual} onPress={() => escolher(v)} />)}
      </View>
    </View>
  );
  const rotuloInstrucoes = t('Instruções para a IA', 'Instructions for the AI', 'Instrucciones para la IA');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior="padding">
      <CabecalhoVoltar titulo={t('Perfil do negócio', 'Business profile', 'Perfil del negocio')} subtitulo={t('A IA escreve com base nisto', 'The AI writes based on this', 'La IA escribe a partir de esto')} rotuloVoltar={t('Voltar', 'Back', 'Volver')} onVoltar={() => router.back()} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }} keyboardShouldPersistTaps="handled">
        {falhou ? <NegociosFalharam tentar={tentar} vez={vezNegocios} /> : null}
        <EscolherNegocio negocios={negocios} escolhido={alvo} onEscolher={trocar} />
        {!f && !erro && !falhou ? <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar o perfil', 'Loading the profile', 'Cargando el perfil')} /> : null}
        {f ? (<View pointerEvents={aGuardar ? 'none' : 'auto'} style={{ gap: espaco.md, opacity: aGuardar ? 0.6 : 1 }}>
          <Campo editable={!aGuardar} rotulo={t('Nome do negócio', 'Business name', 'Nombre del negocio')} value={f.nome} onChangeText={(nome) => mudar({ nome })} maxLength={120} />
          {escolhas(t('Tipo de negócio', 'Business type', 'Tipo de negocio'), tipos(), f.tipo, (tipo) => mudar({ tipo }))}
          {escolhas(t('Tom das respostas', 'Tone of replies', 'Tono de las respuestas'), tons(), f.tom, (tom) => mudar({ tom }))}
          <Text accessibilityElementsHidden style={{ fontSize: 13, color: colors.textoSecundario }}>{rotuloInstrucoes}</Text>
          <TextInput editable={!aGuardar} accessibilityLabel={rotuloInstrucoes} value={f.instrucoes} onChangeText={(instrucoes) => mudar({ instrucoes })} multiline maxLength={2000} placeholderTextColor={colors.textoSecundario}
            placeholder={t('Ex.: Assinar «A equipa do Pátio». Nas queixas, convidar a ligar.', 'E.g.: Sign as “The Pátio team”. For complaints, invite them to call.', 'Ej.: Firmar «El equipo del Pátio». En las quejas, invitar a llamar.')}
            style={{ minHeight: 110, textAlignVertical: 'top', borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }} />
          <Campo editable={!aGuardar} rotulo={t('Palavras-chave, separadas por vírgulas', 'Keywords, separated by commas', 'Palabras clave, separadas por comas')} value={f.palavras} onChangeText={(palavras) => mudar({ palavras })} />
        </View>) : null}
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {guardado ? <Text style={{ color: colors.marca }}>{t('Perfil guardado.', 'Profile saved.', 'Perfil guardado.')}</Text> : null}
        {f ? <Botao titulo={t('Guardar', 'Save', 'Guardar')} onPress={guardar} aCarregar={aGuardar} /> : erro ? <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={() => setVez((v) => v + 1)} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
