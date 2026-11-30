// RJ-5.8: opções de tipo de negócio e tom de voz, partilhadas pelo perfil do negócio e pela gestão de clientes da agência.
// `label` é o português (o servidor usa-o); `en`/`es` servem para mostrar o ecrã na língua escolhida.
export type BusinessOption = { value: string; label: string; en: string; es: string };

export const BUSINESS_TYPES: BusinessOption[] = [
  { value: "restaurant", label: "Restaurante", en: "Restaurant", es: "Restaurante" },
  { value: "hotel", label: "Hotelaria", en: "Hospitality", es: "Hostelería" },
  { value: "retail", label: "Retalho", en: "Retail", es: "Comercio" },
  { value: "service", label: "Serviços", en: "Services", es: "Servicios" },
  { value: "health", label: "Saúde", en: "Health", es: "Salud" },
  { value: "beauty", label: "Beleza & Bem-Estar", en: "Beauty & wellness", es: "Belleza y bienestar" },
  { value: "real-estate", label: "Imobiliária", en: "Real estate", es: "Inmobiliaria" },
  { value: "other", label: "Outro", en: "Other", es: "Otro" },
];

export const BRAND_TONES: BusinessOption[] = [
  { value: "professional", label: "Profissional", en: "Professional", es: "Profesional" },
  { value: "friendly", label: "Amigável", en: "Friendly", es: "Amable" },
  { value: "casual", label: "Informal", en: "Casual", es: "Informal" },
  { value: "grateful", label: "Agradecido", en: "Grateful", es: "Agradecido" },
  { value: "witty", label: "Bem-humorado", en: "Witty", es: "Con humor" },
];

/** O texto da opção na língua do ecrã (pt, en ou es). */
export const optionText = (o: BusinessOption, lang: string): string => (lang === "en" ? o.en : lang === "es" ? o.es : o.label);
