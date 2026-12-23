import { useClerk, useUser } from '@clerk/expo';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Botao, Cabecalho, Cartao, Icone, Text, TextoErro } from '@/components/ui';
import { useApi } from '@/lib/api';
import { mudarDemo } from '@/lib/conta';
import { epocaAtual } from '@/lib/epoca-conta';
import { textoDoErro } from '@/lib/errors';
import { t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { desligarNotificacoes } from '@/lib/push';
import { NOME_PLANO } from '@/lib/plans';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

type Conta = { key: string; label: string; business?: string | null; establishments: number; reviews: number };

/** Nomes dos planos iguais aos do site; uma conta nova no servidor aparece com o nome de lá. */
const nome = (c: Conta) => ({
  trial: NOME_PLANO.trial, starter: NOME_PLANO.starter, pro: NOME_PLANO.pro, agencia: NOME_PLANO.agency,
  'trial-expirado': t('Gratuito por renovar', 'Gratuito, to renew', 'Gratuito por renovar'),
  membro: t('Membro da equipa', 'Team member', 'Miembro del equipo'),
}[c.key] || c.label);
const detalhe = (c: Conta) => c.key === 'membro'
  ? t('Trabalha na conta da agência', "Works in the agency's account", 'Trabaja en la cuenta de la agencia')
  : `${c.business || `${c.establishments} ${t('clientes', 'clients', 'clientes')}`} · ${c.reviews} ${t('avaliações', 'reviews', 'reseñas')}`;

// Maqueta 6B (aprovada a 23/12/2026): quem gere a plataforma não vê os separadores de cliente.
export function Administracao() {
  useAparencia();
  const api = useApi();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [aEntrar, setAEntrar] = useState<string | null>(null);
  const [erro, setErro, vezErro] = useErro();

  const carregar = () => {
    setErro(null);
    api<{ sandboxes: Conta[] }>('/backoffice/sandboxes').then((r) => setContas(r.sandboxes))
      .catch((e) => setErro(textoDoErro(e, t('Não foi possível carregar as contas de demonstração.', 'Could not load the demo accounts.', 'No se pudieron cargar las cuentas de demostración.'))));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(carregar, [api]);

  const entrar = async (c: Conta) => {
    if (aEntrar) return;
    setAEntrar(c.key); setErro(null);
    const desde = epocaAtual();
    try {
      const r = await api<{ userId: number }>(`/backoffice/sandboxes/${c.key}/enter`, { method: 'POST' });
      if (desde !== epocaAtual()) return; // terminou a sessão entretanto
      mudarDemo({ userId: r.userId, label: c.business ? `${nome(c)} · ${c.business}` : nome(c) });
    } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível abrir esta conta.', 'Could not open this account.', 'No se pudo abrir esta cuenta.')));
      setAEntrar(null);
    }
  };
  const sair = async () => { await desligarNotificacoes(api); await signOut(); };

  return (
    <>
      <Cabecalho titulo={t('Conta de administração', 'Administration account', 'Cuenta de administración')} subtitulo={user?.primaryEmailAddress?.emailAddress} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}>
        <Text style={{ lineHeight: 23 }}>{t('Esta conta gere a plataforma: não tem plano nem avaliações. Escolha uma conta de demonstração para ver a app como um cliente.', 'This account manages the platform: it has no plan and no reviews. Choose a demo account to see the app as a customer.', 'Esta cuenta gestiona la plataforma: no tiene plan ni reseñas. Elija una cuenta de demostración para ver la app como un cliente.')}</Text>
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        {contas ? contas.map((c) => (
          <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`${nome(c)}. ${detalhe(c)}`} accessibilityState={{ busy: aEntrar === c.key }} onPress={() => entrar(c)} style={{ minHeight: 48 }}>
            <Cartao style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, opacity: aEntrar && aEntrar !== c.key ? 0.6 : 1 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17 }}>{nome(c)}</Text>
                <Text style={{ fontSize: 13, color: colors.textoSecundario }}>{detalhe(c)}</Text>
              </View>
              {aEntrar === c.key ? <ActivityIndicator color={colors.marca} /> : <Icone nome={{ ios: 'chevron.right', android: 'chevron_right' }} cor={colors.textoSecundario} />}
            </Cartao>
          </Pressable>
        )) : erro ? <Botao titulo={t('Tentar de novo', 'Try again', 'Volver a intentarlo')} onPress={carregar} />
          : <ActivityIndicator color={colors.marca} accessibilityLabel={t('A carregar as contas de demonstração', 'Loading the demo accounts', 'Cargando las cuentas de demostración')} />}
        <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textoSecundario }}>{t('Dados inventados. A IA escreve a sério; ligar, publicar e pagar estão desligados.', 'Made-up data. The AI really writes; connecting, posting and paying are turned off.', 'Datos inventados. La IA escribe de verdad; conectar, publicar y pagar están desactivados.')}</Text>
        <Botao titulo={t('Terminar sessão', 'Sign out', 'Cerrar sesión')} variante="contorno" icone={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }} onPress={sair} />
      </ScrollView>
    </>
  );
}
