// Aplica a língua do telemóvel (PT, EN ou ES) à app. Importado uma vez no arranque.
import { getLocales } from 'expo-localization';

import { definirLingua, linguaDe } from './i18n-core';

function linguasDoTelemovel(): string[] {
  try {
    return getLocales().map((l) => l.languageTag || l.languageCode || '');
  } catch {
    return [];
  }
}

definirLingua(linguaDe(linguasDoTelemovel()));

export * from './i18n-core';
