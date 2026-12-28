import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { Linha, Seccao } from '@/components/lista';
import { Notificacoes } from '@/components/notificacoes';
import { Botao, Cabecalho, Cartao, Icone, Text, TextoErro } from '@/components/ui';
import { coisasParaVer, diaMes, hora, nomeDaPlataforma, quando, textoDaPassagem, vezes, type Saude as DadosSaude } from '@/lib/administracao';
import { API_URL, useApi } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { localeAtual, t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

type Servidor = { ok: boolean; ms: number };

/** Pedido público, sem sessão: diz se o site responde mesmo quando o resto falha. */
async function medirServidor(): Promise<Servidor> {
  const inicio = Date.now();
  const parar = new AbortController();
  const relogio = setTimeout(() => parar.abort(), 10_000);
  try {
    const r = await fetch(`${API_URL}/health`, { signal: parar.signal });
    return { ok: r.ok, ms: Date.now() - inicio };
  } catch {
    return { ok: false, ms: Date.now() - inicio };
  } finally { clearTimeout(relogio); }
}

// Maqueta 11A (aprovada a 23/12/2026): em cima, a resposta a «está tudo bem?». Só para consulta.
export function Saude() {
  useAparencia();
  const api = useApi();
  const [dados, setDados] = useState<DadosSaude | null>(null);
  const [servidor, setServidor] = useState<Servidor | null>(null);
  const [aAtualizar, setAAtualizar] = useState(false);
  const [erro, setErro, vezErro] = useErro();

  const carregar = useCallback(async () => {
    setAAtualizar(true); setErro(null);
    const [s, d] = await Promise.all([
      medirServidor(),
      api<DadosSaude>('/backoffice/health').catch((e) => {
        setErro(textoDoErro(e, t('Não foi possível ler o estado da app.', 'Could not read the app status.', 'No se pudo leer el estado de la app.')));
        return null;
      }),
    ]);
    setServidor(s);
    if (d) setDados(d);
    setAAtualizar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const total = dados && servidor ? dados.problems + (servidor.ok ? 0 : 1) : null;
  const bem = total === 0;
  const cor = (ok: boolean) => (ok ? colors.sucesso : colors.perigo);
  const segundos = (ms: number) => `${(ms / 1000).toLocaleString(localeAtual(), { maximumFractionDigits: 1, minimumFractionDigits: 1 })} s`;

  return (
    <>
      <Cabecalho titulo={t('Saúde da app', 'App health', 'Salud de la app')} subtitulo={dados ? t(`Atualizado às ${hora(dados.at)}`, `Updated at ${hora(dados.at)}`, `Actualizado a las ${hora(dados.at)}`) : undefined} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}
        refreshControl={<RefreshControl refreshing={aAtualizar} onRefresh={carregar} tintColor={colors.marca} />}>
        {total !== null && !erro ? (
          <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
            <Icone tamanho={30} cor={bem ? colors.sucesso : colors.aviso} nome={bem ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'exclamationmark.triangle.fill', android: 'warning' }} />
            <View style={{ flex: 1 }}>
              <Text accessibilityLiveRegion="polite" style={{ fontSize: 17 }}>{coisasParaVer(total)}</Text>
              {bem ? null : <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('O resto está a funcionar', 'The rest is working', 'Lo demás funciona')}</Text>}
            </View>
          </Cartao>
        ) : null}
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {erro ? <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} variante="contorno" onPress={carregar} aCarregar={aAtualizar} /> : null}

        {servidor ? (<>
          <Seccao titulo={t('Serviço', 'Service', 'Servicio')} />
          <Cartao style={{ paddingVertical: 2 }}>
            <Linha ultima={!dados} ponto={cor(servidor.ok)} titulo={t('Site e servidor', 'Website and server', 'Web y servidor')}
              detalhe={servidor.ok ? t('Respondeu agora', 'Responded just now', 'Ha respondido ahora') : t('Não respondeu, ou o telemóvel está sem rede', 'No response, or the phone is offline', 'No responde, o el móvil está sin conexión')}
              valor={servidor.ok ? segundos(servidor.ms) : t('Falhou', 'Failed', 'Falló')} />
            {dados ? (<>
              <Linha ponto={cor(dados.hourly.ok)} titulo={t('Avaliações novas', 'New reviews', 'Reseñas nuevas')} valor={textoDaPassagem(dados.hourly)}
                detalhe={[t('Hora a hora', 'Every hour', 'Cada hora'), dados.hourly.at && quando(dados.hourly.at), dados.hourly.error].filter(Boolean).join(' · ')} />
              <Linha ultima ponto={cor(dados.nightly.ok)} titulo={t('Tarefas da noite', 'Nightly tasks', 'Tareas de la noche')} valor={textoDaPassagem(dados.nightly)}
                detalhe={[dados.nightly.at && quando(dados.nightly.at), dados.nightly.error].filter(Boolean).join(' · ') || undefined} />
            </>) : null}
          </Cartao>
        </>) : <ActivityIndicator color={colors.marca} accessibilityLabel={t('A ler o estado da app', 'Reading the app status', 'Leyendo el estado de la app')} />}

        {dados ? (<>
          <Seccao titulo={t('Ligações dos clientes', 'Customer connections', 'Conexiones de los clientes')} />
          <Cartao style={{ paddingVertical: 2 }}>
            {dados.connections.failing.map((c) => (
              <Linha key={c.id} ponto={colors.destaque} titulo={c.expired ? t('Ligação expirada', 'Connection expired', 'Conexión caducada') : t('Ligação a falhar', 'Connection failing', 'Conexión con fallos')}
                detalhe={[nomeDaPlataforma(c.platform), c.email].filter(Boolean).join(' · ')}
                valor={!c.lastSyncAt ? undefined : c.expired ? t(`Desde ${diaMes(c.lastSyncAt)}`, `Since ${diaMes(c.lastSyncAt)}`, `Desde ${diaMes(c.lastSyncAt)}`)
                  : t(`Tentou ${quando(c.lastSyncAt)}`, `Tried ${quando(c.lastSyncAt)}`, `Intentó ${quando(c.lastSyncAt)}`)} />
            ))}
            {dados.connections.pending ? <Linha ponto={colors.textoSecundario} titulo={dados.connections.pending === 1 ? t('1 ligação por acabar', '1 unfinished connection', '1 conexión sin terminar') : t(`${dados.connections.pending} ligações por acabar`, `${dados.connections.pending} unfinished connections`, `${dados.connections.pending} conexiones sin terminar`)}
              detalhe={t('O cliente ainda não escolheu o local ou a página', 'The customer has not chosen the location or page yet', 'El cliente aún no ha elegido el local o la página')} /> : null}
            <Linha ultima ponto={dados.connections.ok ? colors.sucesso : colors.textoSecundario}
              titulo={dados.connections.ok === 1 ? t('1 ligação a funcionar', '1 connection working', '1 conexión funciona') : t(`${dados.connections.ok} ligações a funcionar`, `${dados.connections.ok} connections working`, `${dados.connections.ok} conexiones funcionan`)}
              detalhe={dados.connections.platforms.map(nomeDaPlataforma).join(', ') || undefined} />
          </Cartao>

          <Seccao titulo={t('Erros técnicos por ver', 'Technical errors to check', 'Errores técnicos por ver')} />
          <Cartao style={{ paddingVertical: 2 }}>
            {dados.errors.length ? dados.errors.map((e, i) => (
              <Linha key={e.key} ultima={i === dados.errors.length - 1} ponto={colors.perigo} titulo={e.message}
                detalhe={[e.source === 'server' ? t('Servidor', 'Server', 'Servidor') : e.path?.startsWith('app ') ? 'App' : t('Site', 'Website', 'Web'), e.paths > 1 ? t(`${e.paths} páginas`, `${e.paths} pages`, `${e.paths} páginas`) : e.path, vezes(e.count)].filter(Boolean).join(' · ')}
                valor={diaMes(e.lastSeen)} />
            )) : <Linha ultima ponto={colors.sucesso} titulo={t('Nenhum', 'None', 'Ninguno')} />}
          </Cartao>
          {dados.errors.length ? <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{t('Marcam-se como vistos no site, no Backoffice.', 'Mark them as seen on the website, in the Backoffice.', 'Se marcan como vistos en la web, en el Backoffice.')}</Text> : null}
        </>) : null}

        <Notificacoes canal="administracao" titulo={t('Bugs e problemas na app', 'Bugs and app problems', 'Errores y problemas de la app')} detalhe={t('Quando chega um bug ou algo falha', 'When a bug arrives or something fails', 'Cuando llega un error o algo falla')} />
      </ScrollView>
    </>
  );
}
