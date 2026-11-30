// RJ-11.4: notificações de novas avaliações. O servidor envia depois da sincronização diária
// (api/cron/sync-reviews.ts → server/services/push-service.ts); aqui pede-se autorização,
// obtém-se o token do Expo e regista-se em /api/push/token.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHAVE = 'rj.push.token';

type Api = <T = unknown>(path: string, init?: RequestInit) => Promise<T>;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export const tokenGuardado = () => SecureStore.getItemAsync(CHAVE);

/** Liga as notificações neste telemóvel. Devolve uma mensagem de erro para mostrar, ou null. */
export async function ligarNotificacoes(api: Api): Promise<string | null> {
  if (!Device.isDevice) return 'As notificações só funcionam num telemóvel real.';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('avaliacoes', {
      name: 'Novas avaliações',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'Sem autorização para notificações. Pode ligá-las nas definições do telemóvel.';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await api('/push/token', { method: 'POST', body: JSON.stringify({ token, platform: Platform.OS }) });
  await SecureStore.setItemAsync(CHAVE, token);
  return null;
}

export async function desligarNotificacoes(api: Api): Promise<void> {
  const token = await tokenGuardado();
  if (token) {
    await api('/push/token', { method: 'DELETE', body: JSON.stringify({ token }) }).catch(() => undefined);
    await SecureStore.deleteItemAsync(CHAVE);
  }
}
