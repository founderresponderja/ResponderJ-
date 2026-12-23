import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';

import { Cartao, Icone, Text, TextoErro } from '@/components/ui';
import { Seccao } from '@/components/lista';
import { useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { desligarNotificacoes, ligarNotificacoes, tokenGuardado, type Canal } from '@/lib/push';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

/** Interruptor das notificações deste telemóvel: avaliações novas (clientes) ou bugs e problemas (administração). */
export function Notificacoes({ canal, titulo, detalhe }: { canal: Canal; titulo: string; detalhe: string }) {
  useAparencia();
  const api = useApi();
  const [ligadas, setLigadas] = useState(false);
  const [aMudar, setAMudar] = useState(false);
  const [erro, setErro, vezErro] = useErro();

  useEffect(() => { tokenGuardado().then((tok) => setLigadas(!!tok)).catch(() => undefined); }, []);

  const mudar = async (ligar: boolean) => {
    setAMudar(true); setErro(null);
    try {
      if (ligar) {
        const erroLigar = await ligarNotificacoes(api, canal);
        if (erroLigar) setErro(erroLigar); else setLigadas(true);
      } else {
        await desligarNotificacoes(api);
        setLigadas(false);
      }
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível ligar as notificações neste telemóvel.', 'Could not turn on notifications on this phone.', 'No se pudieron activar las notificaciones en este móvil.')));
    } finally { setAMudar(false); }
  };

  return (
    <>
      <Seccao titulo={t('Notificações', 'Notifications', 'Notificaciones')} />
      <Cartao style={{ paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <Icone nome={{ ios: 'bell.fill', android: 'notifications' }} cor={colors.marca} />
        <View style={{ flex: 1 }}>
          <Text>{titulo}</Text>
          <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{detalhe}</Text>
        </View>
        <Switch
          accessibilityLabel={`${t('Notificações', 'Notifications', 'Notificaciones')}: ${titulo}. ${detalhe}`}
          value={ligadas}
          disabled={aMudar}
          onValueChange={mudar}
          trackColor={{ true: colors.bordaMarca, false: colors.linha }}
        />
      </Cartao>
      {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
    </>
  );
}
