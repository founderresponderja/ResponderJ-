
export enum Platform {
  GOOGLE = 'Google Maps',
  THE_FORK = 'The Fork',
  BOOKING = 'Booking.com',
  TRIPADVISOR = 'TripAdvisor',
  AIRBNB = 'Airbnb',
  FACEBOOK = 'Facebook',
  YELP = 'Yelp',
  UBER_EATS = 'Uber Eats',
  EXPEDIA = 'Expedia',
  ZOMATO = 'Zomato',
  INSTAGRAM = 'Instagram',
  LINKEDIN = 'LinkedIn',
  TIKTOK = 'TikTok',
  TWITTER = 'Twitter'
}

export enum Tone {
  PROFESSIONAL = 'Profissional',
  FRIENDLY = 'Amigável',
  GRATEFUL = 'Agradecido',
  APOLOGETIC = 'Desculpas/Empático',
  WITTY = 'Bem-humorado'
}

export enum Language {
  // RJ-13.4: "Automática" responde na língua do cliente (pt-PT, en, es, fr, de).
  AUTO = 'Automática (a do cliente)',
  PT = 'Português',
  EN = 'Inglês',
  ES = 'Espanhol',
  FR = 'Francês',
  DE = 'Alemão'
}

export interface ReviewData {
  id: string;
  establishmentId?: number;
  establishmentName?: string;
  platform: Platform;
  customerName: string;
  rating: number; // 1-5
  reviewText: string;
  tone: Tone;
  language: Language;
  extraInstructions?: string;
  generatedResponse?: string;
  sentiment?: 'Positive' | 'Neutral' | 'Negative';
  keywords?: string[];
  createdAt: Date;
  isFavorite?: boolean;
  responseType?: string; // auto_reply, manual, etc.
  responseId?: number;
  approvalStatus?: 'pending' | 'approved' | 'edited' | 'discarded';
  attemptsCount?: number;
}

export type PlanId = 'trial' | 'starter' | 'regular' | 'pro' | 'agency';

export interface Plan {
  id: PlanId;
  price: number;
  credits: number; // Number of AI responses
  users: number;
  nameKey: string; // Translation key
  highlight?: boolean;
}
