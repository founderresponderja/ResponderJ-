import type { SymbolViewProps } from 'expo-symbols';
import { Pressable, View } from 'react-native';

import { Icone, Text } from '@/components/ui';
import { useAparencia } from '@/lib/preferencias';
import { colors, espaco } from '@/theme';

type Nome = Exclude<SymbolViewProps['name'], string>;

export function Seccao({ titulo }: { titulo: string }) {
  return <Text accessibilityRole="header" style={{ fontSize: 13, color: colors.textoSecundario, marginTop: espaco.xs }}>{titulo}</Text>;
}

/** Linha de um cartão: informação, ou botão quando tem `onPress` (seta: abre um ecrã; `fora`: abre outro site). */
export function Linha({ titulo, detalhe, valor, icone, ponto, perigo, ultima, fora, aberta, onPress }: {
  titulo: string; detalhe?: string; valor?: string; icone?: Nome; /** Cor do ponto de estado. O estado vai sempre também em texto. */ ponto?: string;
  perigo?: boolean; ultima?: boolean; fora?: boolean; aberta?: boolean; onPress?: () => void;
}) {
  useAparencia();
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? (fora ? 'link' : 'button') : undefined}
      accessibilityState={aberta === undefined ? undefined : { expanded: aberta }}
      accessibilityLabel={[valor ? `${titulo}: ${valor}` : titulo, detalhe].filter(Boolean).join('. ')}
      onPress={onPress}
      style={{ minHeight: 48, flexDirection: 'row', gap: espaco.md, alignItems: 'center', paddingVertical: 10, borderBottomWidth: ultima ? 0 : 1, borderColor: colors.linha }}>
      {ponto ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: ponto }} /> : null}
      {icone ? <Icone nome={icone} cor={colors.marca} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={perigo ? { color: colors.perigo } : undefined}>{titulo}</Text>
        {detalhe ? <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{detalhe}</Text> : null}
      </View>
      {valor ? <Text style={{ color: colors.textoSecundario, flexShrink: 1, textAlign: 'right' }}>{valor}</Text> : null}
      {onPress ? <Icone nome={fora ? { ios: 'arrow.up.right.square', android: 'open_in_new' } : { ios: 'chevron.right', android: 'chevron_right' }} cor={colors.textoSecundario} tamanho={20} /> : null}
    </Pressable>
  );
}
