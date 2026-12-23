import * as SecureStore from 'expo-secure-store';

// O guia abre-se sozinho uma vez por conta neste telemóvel; depois, em Definições.
const CHAVE = 'rj.guia';
const ler = () => { try { return (SecureStore.getItem(CHAVE) || '').split('|').filter(Boolean); } catch { return []; } };
export const guiaVisto = (userId: string) => ler().includes(userId);
export const marcarGuiaVisto = (userId: string) => { SecureStore.setItemAsync(CHAVE, [userId, ...ler().filter((x) => x !== userId)].slice(0, 5).join('|')).catch(() => undefined); };
