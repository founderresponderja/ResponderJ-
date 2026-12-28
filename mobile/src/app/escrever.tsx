import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';

import { EscolherNegocio, NegociosFalharam, useNegocios } from '@/components/negocios';
import { Botao, CabecalhoVoltar, Campo, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { nomePlataforma } from '@/lib/inbox';
import { dataDoCampo, dataParaCampo, PLATAFORMAS_A_MAO, posicaoAMao } from '@/lib/passos';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco, fonte, raio } from '@/theme';
import { ecraDeErro } from '@/components/ecra-de-erro';

export const ErrorBoundary = ecraDeErro('escrever');

// Maqueta 2B (aprovada a 23/12/2026): avaliações das plataformas sem ligação direta.
export default function Escrever() {
  useAparencia();
  const api = useApi();
  const { negocios, pronto, falhou, vez: vezNegocios, tentar } = useNegocios();
  // Vindo de «Plataformas», já traz a plataforma (e o negócio, numa agência).
  const params = useLocalSearchParams<{ plataforma?: string; negocio?: string }>();
  const pedida = posicaoAMao(params.plataforma);
  const [negocio, setNegocio] = useState<number | null>(Number(params.negocio) || null);
  const [plataforma, setPlataforma] = useState<string>(PLATAFORMAS_A_MAO[Math.max(0, pedida)]);
  const [mais, setMais] = useState(pedida > 3);
  const [nome, setNome] = useState('');
  const [estrelas, setEstrelas] = useState(0);
  const [texto, setTexto] = useState('');
  const [data, setData] = useState(() => dataParaCampo(new Date()));
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const rotulo = (r: string) => <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{r}</Text>;
  const rotuloTexto = t('Texto da avaliação', 'Review text', 'Texto de la reseña');

  const aberto = useRef(true);
  useEffect(() => { aberto.current = true; return () => { aberto.current = false; }; }, []);

  const guardar = async () => {
    const desde = epocaAtual();
    if (negocios.length > 1 && !negocio) return setErro(t('Escolha o negócio.', 'Choose the business.', 'Elija el negocio.'));
    if (!estrelas) return setErro(t('Escolha a classificação, de 1 a 5 estrelas.', 'Choose the rating, from 1 to 5 stars.', 'Elija la puntuación, de 1 a 5 estrellas.'));
    if (!texto.trim()) return setErro(t('Falta o texto da avaliação.', 'The review text is missing.', 'Falta el texto de la reseña.'));
    const dia = dataDoCampo(data);
    if (!dia) return setErro(t('Escreva a data assim: 21/12/2026. Não pode ser no futuro.', 'Write the date like this: 21/12/2026. It cannot be in the future.', 'Escriba la fecha así: 21/12/2026. No puede ser futura.'));
    setAGuardar(true); setErro(null);
    try {
      const { review } = await api<{ review: { id: number } }>('/inbox/manual', { method: 'POST', body: JSON.stringify({ platform: plataforma, authorName: nome.trim() || undefined, rating: estrelas, reviewText: texto.trim(), reviewDate: dia, establishmentId: negocio ?? undefined }) });
      // Voltou atrás ou mudou de conta enquanto guardava: a avaliação já está na Caixa de entrada, e trocar de ecrã agora tapava os separadores.
      if (aberto.current && desde === epocaAtual()) router.replace(`/review/${review.id}`);
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível guardar a avaliação. Tente outra vez.', 'Could not save the review. Try again.', 'No se pudo guardar la reseña. Inténtelo de nuevo.')));
      setAGuardar(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.fundo }} behavior="padding">
      <CabecalhoVoltar titulo={t('Escrever uma avaliação', 'Add a review', 'Escribir una reseña')} subtitulo={t('Para as plataformas sem ligação direta', 'For platforms without a direct connection', 'Para las plataformas sin conexión directa')} rotuloVoltar={t('Voltar', 'Back', 'Volver')} onVoltar={() => router.back()} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }} keyboardShouldPersistTaps="handled">
        {falhou ? <NegociosFalharam tentar={tentar} vez={vezNegocios} /> : (<>
        <EscolherNegocio negocios={negocios} escolhido={negocio} onEscolher={setNegocio} />
        {rotulo(t('Plataforma', 'Platform', 'Plataforma'))}
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Plataforma', 'Platform', 'Plataforma')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {PLATAFORMAS_A_MAO.slice(0, mais ? undefined : 4).map((p) => <Pilula key={p} rotulo={nomePlataforma(p)} ativa={p === plataforma} onPress={() => setPlataforma(p)} />)}
          {mais ? null : <Pilula acao rotulo={t('Mais…', 'More…', 'Más…')} ativa={false} onPress={() => setMais(true)} />}
        </View>
        <Campo rotulo={t('Nome do cliente (opcional)', 'Customer name (optional)', 'Nombre del cliente (opcional)')} value={nome} onChangeText={setNome} maxLength={120} autoCapitalize="words" />
        {rotulo(t('Classificação', 'Rating', 'Puntuación'))}
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Classificação', 'Rating', 'Puntuación')} style={{ flexDirection: 'row' }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: estrelas === n }} accessibilityLabel={n === 1 ? t('1 estrela', '1 star', '1 estrella') : t(`${n} estrelas`, `${n} stars`, `${n} estrellas`)} onPress={() => setEstrelas(n)} style={{ minHeight: 48, width: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 36, lineHeight: 44, color: n <= estrelas ? colors.destaque : colors.textoSecundario }}>{n <= estrelas ? '★' : '☆'}</Text>
            </Pressable>
          ))}
        </View>
        <Text accessibilityElementsHidden style={{ fontSize: 13, color: colors.textoSecundario }}>{rotuloTexto}</Text>
        <TextInput accessibilityLabel={rotuloTexto} value={texto} onChangeText={setTexto} multiline maxLength={5000}
          style={{ minHeight: 110, textAlignVertical: 'top', borderRadius: raio.controlo, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.cartao, padding: 14, fontFamily: fonte, fontSize: 16, color: colors.texto }} />
        <Campo rotulo={t('Data (dia/mês/ano)', 'Date (day/month/year)', 'Fecha (día/mes/año)')} value={data} onChangeText={setData} keyboardType="numbers-and-punctuation" maxLength={10} style={{ width: 160 }} />
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        <Botao titulo={t('Guardar e responder', 'Save and reply', 'Guardar y responder')} onPress={guardar} aCarregar={aGuardar || !pronto} />
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{t('A IA prepara a resposta. Depois, a app copia-a e abre a plataforma para a colar.', 'AI prepares the reply. Then the app copies it and opens the platform so you can paste it.', 'La IA prepara la respuesta. Después, la app la copia y abre la plataforma para pegarla.')}</Text>
        </>)}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
