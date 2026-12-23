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

import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { alturaControlo, colors, CORES, espaco, fonte, marcaEscura, ouro, petroleo, raio } from '@/theme';
import { demoAtual } from '@/lib/demo';
import { estrelas } from '@/lib/inbox';
import { anunciarAgora, type ErroMostrado } from '@/lib/anunciar-erro';

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[{ fontFamily: fonte, color: colors.texto, fontSize: 16 }, style]} />;
}

/** Ícone do sistema (SF Symbols no iPhone, Material Symbols no Android). Decorativo: o texto ao lado diz o que é. */
export function Icone({ nome, cor, tamanho = 22 }: { nome: Exclude<SymbolViewProps['name'], string>; cor?: string; tamanho?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SymbolView name={nome} size={tamanho} tintColor={cor ?? colors.texto} />
    </View>
  );
}

/** Margem do cimo. Com a faixa da demonstração, é a faixa que fica por baixo da barra do telemóvel. */
export function useTopo(): number {
  const { top } = useSafeAreaInsets();
  return demoAtual() ? 0 : top;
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
  icone,
  style,
}: {
  titulo: string;
  onPress: () => void;
  variante?: Variante;
  aCarregar?: boolean;
  /** Ecrã de entrada, sempre escuro: igual nos dois modos. */
  escuro?: boolean;
  /** Contorno vermelho: ações que desfazem algo (ex.: retirar uma resposta publicada). */
  perigo?: boolean;
  /** Indisponível (ex.: sem rede): cinzento, não reage e o leitor de ecrã diz «indisponível». */
  desativado?: boolean;
  icone?: Exclude<SymbolViewProps['name'], string>;
  style?: ViewStyle;
}) {
  const fundo = desativado ? colors.linha : variante === 'principal' ? colors.fundoMarca : variante === 'destaque' ? (escuro ? ouro[500] : colors.destaque) : 'transparent';
  const corTexto = desativado ? colors.textoSecundario :
    variante === 'principal' ? '#FFFFFF' : variante === 'destaque' ? marcaEscura : escuro ? '#FFFFFF' : perigo ? colors.perigo : colors.marca;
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
          flexDirection: 'row',
          gap: espaco.sm,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}>
      {aCarregar ? <ActivityIndicator color={corTexto} /> : (
        <>
          {icone ? <Icone nome={icone} cor={corTexto} tamanho={20} /> : null}
          <Text style={{ color: corTexto }}>{titulo}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Campo({ rotulo, rotuloClaro, ...props }: TextInputProps & { rotulo: string; /** Ecrã de entrada: rótulo claro e campo branco nos dois modos. */ rotuloClaro?: boolean }) {
  const c = rotuloClaro ? CORES.claras : colors;
  return (
    <View style={{ gap: espaco.xs }}>
      {/* O rótulo vai para o próprio campo (accessibilityLabel): sem isso, o leitor de ecrã anunciava
          só «caixa de edição». No iPhone o texto visível fica escondido do VoiceOver (lia-o duas vezes);
          no Android fica visível ao TalkBack, que num campo já preenchido lê o texto escrito e não o rótulo. */}
      <Text accessibilityElementsHidden style={{ fontSize: 13, color: rotuloClaro ? '#C9D6D7' : colors.textoSecundario }}>{rotulo}</Text>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={c.textoSecundario}
        {...props}
        style={[
          {
            height: alturaControlo,
            borderRadius: raio.controlo,
            borderWidth: 1,
            borderColor: c.linha,
            backgroundColor: c.cartao,
            paddingHorizontal: 14,
            fontFamily: fonte,
            fontSize: 16,
            color: c.texto,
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
export function Cabecalho({ titulo, subtitulo, saudacao, acao }: { titulo: string; subtitulo?: string; saudacao?: string; /** À direita: a Sofia e, na Caixa de entrada, o «+». */ acao?: ReactNode }) {
  const topo = useTopo();
  return (
    <View style={{ backgroundColor: colors.cabecalho, paddingTop: topo + espaco.md, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.sm }}>
      <View style={{ flex: 1 }}>
      {saudacao ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginBottom: 2 }}>{saudacao}</Text> : null}
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 20 }}>{titulo}</Text>
      {subtitulo ? <Text style={{ color: '#FFFFFF', opacity: 0.85, fontSize: 13, marginTop: 2 }}>{subtitulo}</Text> : null}
      </View>
      {acao}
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
export function Pilula({ rotulo, ativa, onPress, acao = false, varias = false }: { rotulo: string; ativa: boolean; onPress: () => void; /** «Mais…»: é uma ação, não uma opção. */ acao?: boolean; /** Podem escolher-se várias. */ varias?: boolean }) {
  return (
    <Pressable
      accessibilityRole={acao ? 'button' : varias ? 'checkbox' : 'radio'}
      accessibilityState={acao ? undefined : { checked: ativa }}
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: ativa ? colors.bordaMarca : colors.linha, backgroundColor: ativa ? colors.fundoMarca : colors.cartao }}>
      <Text style={{ fontSize: 14, color: ativa ? '#FFFFFF' : colors.texto }}>{rotulo}</Text>
    </Pressable>
  );
}

/** Cabeçalho petróleo com «‹» para voltar (ecrãs abertos por cima dos separadores). */
export function CabecalhoVoltar({ titulo, subtitulo, rotuloVoltar, onVoltar }: { titulo: string; subtitulo?: string; rotuloVoltar: string; onVoltar: () => void }) {
  const topo = useTopo();
  return (
    <View style={{ backgroundColor: colors.cabecalho, paddingTop: topo + espaco.sm, paddingBottom: 14, paddingHorizontal: espaco.lg, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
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
        <Text style={{ color: ouro[500], fontSize: 18 * k }}>{'★'.repeat(n)}</Text>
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
      style={[{ flexDirection: 'row', gap: 8, backgroundColor: colors.faixa, borderWidth: 1, borderColor: colors.faixaLinha, borderRadius: raio.controlo, padding: 12 }, style]}>
      <Text style={{ color: colors.faixaTexto, fontSize: 13 }} accessibilityElementsHidden importantForAccessibility="no">⚠</Text>
      <Text style={{ color: colors.faixaTexto, fontSize: 13, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}

/** Duas ou três vistas do mesmo ecrã (maquetas 3 e 4). */
export function Segmentos<V extends string>({ opcoes, atual, onMudar }: { opcoes: readonly (readonly [V, string])[]; atual: V; onMudar: (v: V) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.linha, borderRadius: raio.controlo, padding: 3 }}>
      {opcoes.map(([v, nome]) => (
        <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: atual === v }} onPress={() => onMudar(v)}
          style={{ minHeight: 44, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: atual === v ? colors.cartao : 'transparent' }}>
          <Text style={{ fontSize: 15, color: atual === v ? colors.marca : colors.texto }}>{nome}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Aviso para ler antes de publicar (fundo ouro claro). */
export function Nota({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: espaco.md, backgroundColor: colors.faixa, borderWidth: 1, borderColor: colors.faixaLinha, borderRadius: raio.controlo, padding: 12 }}>
      <Icone nome={{ ios: 'exclamationmark.triangle.fill', android: 'warning' }} cor={colors.faixaTexto} tamanho={20} />
      <Text style={{ flex: 1, color: colors.faixaTexto, fontSize: 13, lineHeight: 18 }}>{children}</Text>
    </View>
  );
}
