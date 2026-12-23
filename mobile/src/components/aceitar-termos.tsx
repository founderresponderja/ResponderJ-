import { useClerk } from '@clerk/expo';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Linha } from '@/components/lista';
import { Botao, Cabecalho, Cartao, Icone, Text, TextoErro } from '@/components/ui';
import { SITE_URL } from '@/lib/api';
import { textoDoErro } from '@/lib/errors';
import { localeAtual, t } from '@/lib/i18n';
import { useAparencia } from '@/lib/preferencias';
import { useErro } from '@/lib/use-erro';
import { colors, espaco } from '@/theme';

const versao = (v?: string) => {
  const d = new Date(`${v}T00:00:00`);
  if (!v || Number.isNaN(d.getTime())) return undefined;
  const data = d.toLocaleDateString(localeAtual(), { day: 'numeric', month: 'long', year: 'numeric' });
  return t(`versão de ${data}`, `version of ${data}`, `versión del ${data}`);
};

// Maqueta 1A (aprovada a 23/12/2026): uma vez por conta, e sempre que um dos documentos muda.
export function AceitarTermos({ pendentes, versoes, aceitar }: { pendentes: string[]; versoes: Record<string, string>; aceitar: () => Promise<void> }) {
  useAparencia();
  const { signOut } = useClerk();
  const [lido, setLido] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro, vezErro] = useErro();
  const documentos = [
    { id: 'terms', titulo: t('Termos e Condições', 'Terms and Conditions', 'Términos y Condiciones'), icone: { ios: 'doc.text', android: 'description' } as const },
    { id: 'privacy', titulo: t('Política de Privacidade', 'Privacy Policy', 'Política de Privacidad'), icone: { ios: 'lock.shield', android: 'privacy_tip' } as const },
  ].filter((d) => pendentes.includes(d.id));

  const continuar = async () => {
    setAGuardar(true); setErro(null);
    try { await aceitar(); } catch (e) {
      setErro(textoDoErro(e, t('Não foi possível guardar. Tente outra vez.', 'Could not save. Try again.', 'No se pudo guardar. Inténtelo de nuevo.')));
      setAGuardar(false);
    }
  };
  const frase = t('Li e aceito os documentos acima.', 'I have read and accept the documents above.', 'He leído y acepto los documentos anteriores.');

  return (
    <>
      <Cabecalho titulo={t('Antes de começar', 'Before you start', 'Antes de empezar')} />
      <ScrollView style={{ flex: 1, backgroundColor: colors.fundo }} contentContainerStyle={{ padding: espaco.lg, gap: espaco.md, paddingBottom: espaco.xxl }}>
        <Text style={{ lineHeight: 23 }}>{t('Para usar o Responder Já, leia e aceite a versão em vigor:', 'To use Responder Já, read and accept the current version:', 'Para usar Responder Já, lea y acepte la versión vigente:')}</Text>
        <Cartao style={{ paddingVertical: 2 }}>
          {documentos.map((d, i) => <Linha key={d.id} titulo={d.titulo} detalhe={versao(versoes[d.id])} icone={d.icone} ultima={i === documentos.length - 1} onPress={() => { WebBrowser.openBrowserAsync(`${SITE_URL}/${d.id}`); }} />)}
        </Cartao>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={frase} accessibilityState={{ checked: lido }} onPress={() => setLido((v) => !v)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <Icone tamanho={26} cor={lido ? colors.marca : colors.textoSecundario} nome={lido ? { ios: 'checkmark.square.fill', android: 'check_box' } : { ios: 'square', android: 'check_box_outline_blank' }} />
          <Text style={{ flex: 1 }}>{frase}</Text>
        </Pressable>
        {erro ? <TextoErro vez={vezErro}>{erro}</TextoErro> : null}
        <Botao titulo={t('Aceitar e continuar', 'Accept and continue', 'Aceptar y continuar')} desativado={!lido} aCarregar={aGuardar} onPress={continuar} />
        <Pressable accessibilityRole="button" onPress={() => signOut()} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.marca, textDecorationLine: 'underline' }}>{t('Terminar sessão', 'Sign out', 'Cerrar sesión')}</Text>
        </Pressable>
        <Cartao style={{ flexDirection: 'row', gap: espaco.md }}>
          <Icone nome={{ ios: 'info.circle', android: 'cookie' }} cor={colors.marca} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, lineHeight: 20 }}>{t('A app não usa cookies, publicidade nem rastreadores. Neste telemóvel só ficam a sua sessão, as suas escolhas (língua, aspeto e notificações) e as últimas avaliações, para abrir sem rede.', 'The app uses no cookies, ads or trackers. This phone only keeps your session, your choices (language, appearance and notifications) and the latest reviews, so they open offline.', 'La app no usa cookies, publicidad ni rastreadores. En este móvil solo quedan su sesión, sus preferencias (idioma, aspecto y notificaciones) y las últimas reseñas, para abrir sin conexión.')}</Text>
          </View>
        </Cartao>
      </ScrollView>
    </>
  );
}
