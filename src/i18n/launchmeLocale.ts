/**
 * Sistema multilingua leggero per LaunchMe UI (JLauncherOS v2).
 * Default: Italiano ('it'), espandibile in EN, ES, FR, DE.
 */

export type LaunchMeLang = 'it' | 'en' | 'es' | 'fr' | 'de';

export const SUPPORTED_LANGS: readonly LaunchMeLang[] = ['it', 'en', 'es', 'fr', 'de'] as const;

export const LANG_LABELS: Record<LaunchMeLang, string> = {
  it: 'IT',
  en: 'EN',
  es: 'ES',
  fr: 'FR',
  de: 'DE',
};

const INTL_LOCALE: Record<LaunchMeLang, string> = {
  it: 'it-IT',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
};

export interface LaunchMeMessages {
  searchPlaceholder: string;
  nowIn: string;
  feels: string;
  sortAZ: string;
  autoGroupFolders: string;
  newFolder: string;
  categories: string;
  focusReady: string;
  focusActive: string;
  sunriseLabel: string;
  sunsetLabel: string;
  humidity: string;
  wind: string;
  precip: string;
  today: string;
  highShort: string;
  lowShort: string;
  noTrack: string;
  noPlayer: string;
  defaultCity: string;
  timeOfDay: {
    morning: string;
    afternoon: string;
    evening: string;
    night: string;
  };
  categoriesTitles: {
    productivity: string;
    utilities: string;
    development: string;
    media: string;
    recent: string;
    games: string;
    hidden: string;
  };
}

const MESSAGES: Record<LaunchMeLang, LaunchMeMessages> = {
  it: {
    searchPlaceholder: 'Cerca',
    nowIn: 'ora a',
    feels: 'percepiti',
    sortAZ: 'Ordina A-Z',
    autoGroupFolders: 'Raggruppa in cartelle',
    newFolder: 'Nuova cartella',
    categories: 'Categorie',
    focusReady: 'Pronto',
    focusActive: 'Focus',
    sunriseLabel: 'Alba',
    sunsetLabel: 'Tramonto',
    humidity: 'Umidità',
    wind: 'Vento',
    precip: 'Pioggia',
    today: 'Oggi',
    highShort: 'Max',
    lowShort: 'Min',
    noTrack: 'Nessun brano',
    noPlayer: 'Avvia Spotify o Musica',
    defaultCity: 'Bari',
    timeOfDay: {
      morning: 'Mattina',
      afternoon: 'Pomeriggio',
      evening: 'Sera',
      night: 'Notte',
    },
    categoriesTitles: {
      productivity: 'Produttività & Finanza',
      utilities: 'Utility & Sistema',
      development: 'Sviluppo & Engineering',
      media: 'Media & Musica',
      recent: 'Usate di Recente',
      games: 'Giochi & Extra',
      hidden: 'Nascoste',
    },
  },
  en: {
    searchPlaceholder: 'Search',
    nowIn: 'now in',
    feels: 'feels',
    sortAZ: 'Sort A-Z',
    autoGroupFolders: 'Auto group in folders',
    newFolder: 'New folder',
    categories: 'Categories',
    focusReady: 'Ready',
    focusActive: 'Focus',
    sunriseLabel: 'Sunrise',
    sunsetLabel: 'Sunset',
    humidity: 'Humidity',
    wind: 'Wind',
    precip: 'Precip',
    today: 'Today',
    highShort: 'H',
    lowShort: 'L',
    noTrack: 'Not Playing',
    noPlayer: 'Open Spotify or Music',
    defaultCity: 'New York',
    timeOfDay: {
      morning: 'Morning',
      afternoon: 'Afternoon',
      evening: 'Evening',
      night: 'Night',
    },
    categoriesTitles: {
      productivity: 'Productivity & Finance',
      utilities: 'Utilities',
      development: 'Development',
      media: 'Social & Media',
      recent: 'Recently Used',
      games: 'Games & Entertainment',
      hidden: 'Hidden',
    },
  },
  es: {
    searchPlaceholder: 'Buscar',
    nowIn: 'ahora en',
    feels: 'sensación',
    sortAZ: 'Ordenar A-Z',
    autoGroupFolders: 'Agrupar en carpetas',
    newFolder: 'Nueva carpeta',
    categories: 'Categorías',
    focusReady: 'Listo',
    focusActive: 'Enfoque',
    sunriseLabel: 'Amanecer',
    sunsetLabel: 'Atardecer',
    humidity: 'Humedad',
    wind: 'Viento',
    precip: 'Lluvia',
    today: 'Hoy',
    highShort: 'Máx',
    lowShort: 'Mín',
    noTrack: 'Sin música',
    noPlayer: 'Abre Spotify o Música',
    defaultCity: 'Madrid',
    timeOfDay: {
      morning: 'Mañana',
      afternoon: 'Tarde',
      evening: 'Noche',
      night: 'Madrugada',
    },
    categoriesTitles: {
      productivity: 'Productividad y Finanzas',
      utilities: 'Utilidades',
      development: 'Desarrollo',
      media: 'Medios y Música',
      recent: 'Recientes',
      games: 'Juegos y Ocio',
      hidden: 'Ocultas',
    },
  },
  fr: {
    searchPlaceholder: 'Rechercher',
    nowIn: 'actuellement à',
    feels: 'ressenti',
    sortAZ: 'Trier A-Z',
    autoGroupFolders: 'Grouper en dossiers',
    newFolder: 'Nouveau dossier',
    categories: 'Catégories',
    focusReady: 'Prêt',
    focusActive: 'Focus',
    sunriseLabel: 'Lever',
    sunsetLabel: 'Coucher',
    humidity: 'Humidité',
    wind: 'Vent',
    precip: 'Pluie',
    today: "Aujourd'hui",
    highShort: 'Max',
    lowShort: 'Min',
    noTrack: 'Aucune lecture',
    noPlayer: 'Ouvrir Spotify ou Musique',
    defaultCity: 'Paris',
    timeOfDay: {
      morning: 'Matin',
      afternoon: 'Après-midi',
      evening: 'Soir',
      night: 'Nuit',
    },
    categoriesTitles: {
      productivity: 'Productivité & Finance',
      utilities: 'Utilitaires',
      development: 'Développement',
      media: 'Médias & Musique',
      recent: 'Récentes',
      games: 'Jeux & Divertissement',
      hidden: 'Masquées',
    },
  },
  de: {
    searchPlaceholder: 'Suchen',
    nowIn: 'jetzt in',
    feels: 'gefühlt',
    sortAZ: 'A-Z sortieren',
    autoGroupFolders: 'Automatisch gruppieren',
    newFolder: 'Neuer Ordner',
    categories: 'Kategorien',
    focusReady: 'Bereit',
    focusActive: 'Fokus',
    sunriseLabel: 'Sonnenaufgang',
    sunsetLabel: 'Sonnenuntergang',
    humidity: 'Feuchtigkeit',
    wind: 'Wind',
    precip: 'Regen',
    today: 'Heute',
    highShort: 'Max',
    lowShort: 'Min',
    noTrack: 'Keine Wiedergabe',
    noPlayer: 'Spotify oder Musik öffnen',
    defaultCity: 'Berlin',
    timeOfDay: {
      morning: 'Morgen',
      afternoon: 'Nachmittag',
      evening: 'Abend',
      night: 'Nacht',
    },
    categoriesTitles: {
      productivity: 'Produktivität & Finanzen',
      utilities: 'Dienstprogramme',
      development: 'Entwicklung',
      media: 'Medien & Musik',
      recent: 'Zuletzt verwendet',
      games: 'Spiele & Freizeit',
      hidden: 'Ausgeblendet',
    },
  },
};

export function getMessages(lang: LaunchMeLang = 'it'): LaunchMeMessages {
  return MESSAGES[lang] ?? MESSAGES.it;
}

export function formatMonthName(date: Date, lang: LaunchMeLang = 'it'): string {
  const raw = new Intl.DateTimeFormat(INTL_LOCALE[lang] ?? 'it-IT', { month: 'long' }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatShortWeekday(date: Date, lang: LaunchMeLang = 'it'): string {
  const raw = new Intl.DateTimeFormat(INTL_LOCALE[lang] ?? 'it-IT', { weekday: 'short' }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/\.$/, '');
}

export function formatShortMonth(date: Date, lang: LaunchMeLang = 'it'): string {
  const raw = new Intl.DateTimeFormat(INTL_LOCALE[lang] ?? 'it-IT', { month: 'short' }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1).replace(/\.$/, '');
}

export function formatDaysLeft(days: number, lang: LaunchMeLang = 'it'): string {
  switch (lang) {
    case 'en':
      return days === 1 ? '1 day left' : `${days} days left`;
    case 'es':
      return days === 1 ? '1 día restante' : `${days} días restantes`;
    case 'fr':
      return days === 1 ? '1 jour restant' : `${days} jours restants`;
    case 'de':
      return days === 1 ? '1 Tag übrig' : `${days} Tage übrig`;
    case 'it':
    default:
      return days === 1 ? '1 giorno rimasto' : `${days} giorni rimasti`;
  }
}
