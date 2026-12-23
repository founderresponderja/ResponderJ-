import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Pilula, Text } from '@/components/ui';
import { useApi } from '@/lib/api';
import { t } from '@/lib/i18n';
import { colors, espaco } from '@/theme';

export type Negocio = { id: number; name: string };

/** Negócios de uma agência. Nas outras contas o servidor recusa o pedido e a lista fica vazia: há um só negócio. */
export function useNegocios(): { negocios: Negocio[]; pronto: boolean } {
  const api = useApi();
  const [estado, setEstado] = useState<{ negocios: Negocio[]; pronto: boolean }>({ negocios: [], pronto: false });
  useEffect(() => {
    let ativo = true;
    api<Negocio[]>('/agency/clients').then((n) => ativo && setEstado({ negocios: Array.isArray(n) ? n : [], pronto: true })).catch(() => ativo && setEstado({ negocios: [], pronto: true }));
    return () => { ativo = false; };
  }, [api]);
  return estado;
}

export function EscolherNegocio({ negocios, escolhido, onEscolher }: { negocios: Negocio[]; escolhido: number | null; onEscolher: (id: number) => void }) {
  if (negocios.length < 2) return null;
  const rotulo = t('Negócio', 'Business', 'Negocio');
  return (
    <View style={{ gap: espaco.sm }}>
      <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{rotulo}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {negocios.map((n) => <Pilula key={n.id} rotulo={n.name} ativa={n.id === escolhido} onPress={() => onEscolher(n.id)} />)}
      </View>
    </View>
  );
}
