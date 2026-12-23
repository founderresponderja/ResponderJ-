import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Botao, Pilula, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { colors, espaco } from '@/theme';

export type Negocio = { id: number; name: string };

/**
 * Negócios de uma agência. O servidor recusa o pedido (403) às outras contas: há um só negócio. Qualquer outra falha é mesmo uma
 * falha: sem a lista não se sabe de que cliente se trata, e não se pode guardar.
 */
export function useNegocios(): { negocios: Negocio[]; pronto: boolean; falhou: boolean; vez: number; tentar: () => void } {
  const api = useApi();
  const [estado, setEstado] = useState<{ negocios: Negocio[]; pronto: boolean; falhou: boolean }>({ negocios: [], pronto: false, falhou: false });
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let ativo = true;
    setEstado({ negocios: [], pronto: false, falhou: false });
    api<Negocio[]>('/agency/clients')
      .then((n) => { if (ativo) setEstado({ negocios: Array.isArray(n) ? n : [], pronto: true, falhou: false }); })
      .catch((e) => { if (ativo) setEstado({ negocios: [], pronto: e instanceof ApiError && e.status === 403, falhou: !(e instanceof ApiError && e.status === 403) }); });
    return () => { ativo = false; };
  }, [api, vez]);
  return { ...estado, vez, tentar: () => setVez((v) => v + 1) };
}

/** Em vez do formulário, quando não se conseguiu ler a lista. */
export function NegociosFalharam({ tentar, vez }: { tentar: () => void; vez: number }) {
  return (
    <>
      <TextoErro vez={vez}>{t('Não foi possível carregar a conta. Confirme a ligação à internet.', 'Could not load the account. Check your internet connection.', 'No se pudo cargar la cuenta. Compruebe la conexión a internet.')}</TextoErro>
      <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={tentar} />
    </>
  );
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
