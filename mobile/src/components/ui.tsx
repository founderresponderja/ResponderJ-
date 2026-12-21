import { useEffect, useRef, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  Text as RNText,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { alturaControlo, colors, espaco, fonte, ouro, petroleo, raio } from '@/theme';
import { estrelas } from '@/lib/inbox';
import { anunciarAgora, type ErroMostrado } from '@/lib/anunciar-erro';

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[{ fontFamily: fonte, color: colors.texto, fontSize: 16 }, style]} />;
}

type Variante = 'principal' | 'destaque' | 'contorno';

export function Botao({
  titulo,
  onPress,
  variante = 'principal',
  aCarregar = false,
  escuro = false,
  perigo = false,
  desativado = false,
  style,
}: {
  titulo: string;
  onPress: () => void;
  variante?: Variante;
  aCarregar?: boolean;
  /** Botão de contorno sobre fundo escuro (ecrã de entrada). */
  escuro?: boolean;
  /** Contorno vermelho: ações que desfazem algo (ex.: retirar uma resposta publicada). */
  perigo?: boolean;
  /** Indisponível (ex.: sem rede): cinzento, não reage e o leitor de ecrã diz «indisponível». */
  desativado?: boolean;
  style?: ViewStyle;
}) {
  const fundo = desativado ? colors.linha : variante === 'principal' ? colors.marca : variante === 'destaque' ? colors.destaque : 'transparent';
  const corTexto = desativado ? colors.textoSecundario :
    variante === 'principal' ? '#FFFFFF' : variante === 'destaque' ? colors.marcaEscura : escuro ? '#FFFFFF' : perigo ? colors.perigo : colors.marca;
  const borda = desativado ? colors.linha : variante === 'contorno' ? (escuro ? '#9FB9BB' : perigo ? colors.perigo : colors.marca) : 'transparent';
  return (
    <Pressable
      accessibilityRole="button"
      // Com aCarregar o texto dá lugar ao indicador: sem o rótulo, o leitor de ecrã dizia só «botão».
      accessibilityLabel={titulo}
      accessibilityState={{ busy: aCarregar, disabled: desativado }}
      onPress={aCarregar || desativado ? undefined : onPress}
      style={({ pressed }) => [
        {
          height: alturaControlo,
          borderRadius: raio.controlo,
          backgroundColor: fundo,
          borderWidth: 1.5,
          borderColor: borda,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {aCarregar ? <ActivityIndicator color={corTexto} /> : <Text style={{ color: corTexto }}>{titulo}</Text>}
    </Pressable>
  );
}

export function Campo({ rotulo, rotuloClaro, ...props }: TextInputProps & { rotulo: string; rotuloClaro?: boolean }) {
  return (
    <View style={{ gap: espaco.xs }}>
      {/* O rótulo vai para o próprio campo (accessibilityLabel): sem isso, o leitor de ecrã anunciava
          só «caixa de edição». No iPhone o texto visível fica escondido do VoiceOver (lia-o duas vezes);
          no Android fica visível ao TalkBack, que num campo já preenchido lê o texto escrito e não o rótulo. */}
      <Text accessibilityElementsHidden style={{ fontSize: 13, color: rotuloClaro ? '#C9D6D7' : colors.textoSecundario }}>{rotulo}</Text>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={colors.textoSecundario}
        {...props}
        style={[
          {
            height: alturaControlo,
            borderRadius: raio.controlo,
            borderWidth: 1,
            borderColor: colors.linha,
            backgroundColor: '#FFFFFF',
            paddingHorizontal: 14,
            fontFamily: fonte,
            fontSize: 16,
            color: colors.texto,
          },
          props.style,
        ]}
      />
    </View>
  );
}

/**
 * Mensagem de erro anunciada pelo leitor de ecrã quando aparece ou muda. No iPhone, o VoiceOver
 * não lê sozinho um texto com accessibilityRole="alert" nem accessibilityLiveRegion (só o Android).
 */
export function TextoErro({ children, style, vez = 0 }: { children: string; style?: TextStyle; vez?: number }) {
  // vez (de useErro) muda cada vez que o erro é mostrado, mesmo com o texto igual.
  // Regras por sistema em lib/anunciar-erro.ts (no Android a liveRegion já lê as mudanças de texto).
  const anterior = useRef<ErroMostrado | null>(null);
  useEffect(() => {
    const atual = { texto: children, vez };
    if (children && anunciarAgora(anterior.current, atual, Platform.OS)) AccessibilityInfo.announceForAccessibility(children);
    anterior.current = atual;
  }, [children, vez]);
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[{ color: colors.perigo }, style]}>{children}</Text>;
}

/** Cabeçalho petróleo com título e subtítulo, como nas maquetas aprovadas. */
export function Cabecalho({ titulo, subtitulo, saudacao }: { titulo: string; subtitulo?: string; saudacao?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.marca, paddingTop: insets.top + espaco.md, paddingBottom: 14, paddingHorizontal: espaco.lg }}>
      {saudacao ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginBottom: 2 }}>{saudacao}</Text> : null}
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 20 }}>{titulo}</Text>
      {subtitulo ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitulo}</Text> : null}
    </View>
  );
}

export function Cartao({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[
        { backgroundColor: colors.cartao, borderRadius: raio.cartao, borderWidth: 1, borderColor: colors.linha, padding: 14 },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Opção em forma de pílula (tons, línguas): uma escolhida de cada vez. */
export function Pilula({ rotulo, ativa, onPress, acao = false }: { rotulo: string; ativa: boolean; onPress: () => void; /** «Mais…»: é uma ação, não uma opção. */ acao?: boolean }) {
  return (
    <Pressable
      accessibilityRole={acao ? 'button' : 'radio'}
      accessibilityState={acao ? undefined : { checked: ativa }}
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: ativa ? colors.marca : colors.linha, backgroundColor: ativa ? colors.marca : colors.cartao }}>
      <Text style={{ fontSize: 14, color: ativa ? '#FFFFFF' : colors.texto }}>{rotulo}</Text>
    </Pressable>
  );
}

/** Cabeçalho petróleo com «‹» para voltar (ecrãs abertos por cima dos separadores). */
export function CabecalhoVoltar({ titulo, subtitulo, rotuloVoltar, onVoltar }: { titulo: string; subtitulo?: string; rotuloVoltar: string; onVoltar: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: colors.marca, paddingTop: insets.top + espaco.sm, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
      <Pressable accessibilityRole="button" accessibilityLabel={rotuloVoltar} onPress={onVoltar} hitSlop={12} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 24 }}>‹</Text>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20 }} accessibilityRole="header" numberOfLines={1}>{titulo}</Text>
        {subtitulo ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitulo}</Text> : null}
      </View>
    </View>
  );
}

/** RJ-16.1: cartão da avaliação (estrelas, frase e assinatura), igual ao do site. */
export function CartaoAvaliacao({ rating, quote, signature, logo, largura = 220, ref }: { rating: number; quote: string; signature: string; logo?: string | null; largura?: number; ref?: Ref<ComponentRef<typeof View>> }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
    const k = largura / 220;
    return (
      <View ref={ref} collapsable={false} accessible accessibilityLabel={`${estrelas(n).falado}. “${quote}” ${signature}`}
        style={{ width: largura, aspectRatio: 1, backgroundColor: petroleo[700], borderRadius: 14 * k, padding: 18 * k, justifyContent: 'space-between' }}>
        <Text style={{ color: colors.destaque, fontSize: 18 * k }}>{'★'.repeat(n)}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15 * k, lineHeight: 21 * k }} numberOfLines={7}>“{quote}”</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 * k }}>
          <Text style={{ flex: 1, color: '#C9D6D7', fontSize: 10 * k }} numberOfLines={2}>{signature}</Text>
          {logo ? <Image source={{ uri: logo }} accessibilityIgnoresInvertColors style={{ width: 23 * k, height: 23 * k, borderRadius: 4 * k }} /> : null}
        </View>
      </View>
  );
}

/** Faixa «Sem rede» (maqueta aprovada a 21/12/2026): fundo ouro claro, lida pelo leitor de ecrã. */
export function FaixaSemRede({ children, style }: { children: string; style?: ViewStyle }) {
  useEffect(() => { AccessibilityInfo.announceForAccessibility(children); }, [children]);
  return (
    <View accessibilityRole="alert"
      style={[{ flexDirection: 'row', gap: 8, backgroundColor: ouro[50], borderWidth: 1, borderColor: ouro[300], borderRadius: raio.controlo, padding: 12 }, style]}>
      <Text style={{ color: ouro[900], fontSize: 13 }} accessibilityElementsHidden importantForAccessibility="no">⚠</Text>
      <Text style={{ color: ouro[900], fontSize: 13, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}
