// RJ-11.4: notificações de novas avaliações. O servidor envia depois da sincronização de hora a hora
// (server/services/hourly-sync.ts → push-service.ts); aqui pede-se autorização,
// obtém-se o token do Expo e regista-se em /api/push/token.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { linguaAtual, t } from './i18n-core';
import { criarFila } from './push-fila';

const CHAVE = 'rj.push.token';
// Registar, atualizar e retirar o token correm por ordem (ver push-fila.ts).
const emFila = criarFila();

type Api = <T = unknown>(path: string, init?: RequestInit) => Promise<T>;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export const tokenGuardado = () => SecureStore.getItemAsync(CHAVE);

/** Liga as notificações neste telemóvel. Devolve uma mensagem de erro para mostrar, ou null. */
export type Canal = 'avaliacoes' | 'administracao';
export async function ligarNotificacoes(api: Api, canal: Canal = 'avaliacoes'): Promise<string | null> {
  if (!Device.isDevice) return t('As notificações só funcionam num telemóvel real.', 'Notifications only work on a real phone.', 'Las notificaciones solo funcionan en un móvil real.');
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(canal, {
      name: canal === 'administracao' ? t('Bugs e problemas na app', 'Bugs and app problems', 'Errores y problemas de la app') : t('Novas avaliações', 'New reviews', 'Nuevas reseñas'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return t('Sem autorização para notificações. Pode ligá-las nas definições do telemóvel.', 'Notifications are not allowed. You can turn them on in the phone settings.', 'Sin permiso para notificaciones. Puede activarlas en los ajustes del móvil.');
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await emFila(async () => {
    await registar(api, token);
    await SecureStore.setItemAsync(CHAVE, token);
  });
  return null;
}

const registar = (api: Api, token: string) =>
  api('/push/token', { method: 'POST', body: JSON.stringify({ token, platform: Platform.OS, lang: linguaAtual() }) });

/** Ao abrir a app: volta a enviar o token com a língua atual (a pessoa pode ter mudado a língua do telemóvel). */
export function atualizarLinguaNotificacoes(api: Api): Promise<void> {
  return emFila(async () => {
    // Lido dentro da fila: se a pessoa desligou as notificações entretanto, já não há token.
    const token = await tokenGuardado();
    if (token) await registar(api, token).catch(() => undefined);
  });
}

export function desligarNotificacoes(api: Api): Promise<void> {
  return emFila(async () => {
    const token = await tokenGuardado();
    if (token) {
      await api('/push/token', { method: 'DELETE', body: JSON.stringify({ token }) }).catch(() => undefined);
      await SecureStore.deleteItemAsync(CHAVE);
    }
  });
}
