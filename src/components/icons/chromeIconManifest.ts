/**
 * Manifest delle icone Dark Chrome AMOLED presenti in `public/assets/chrome-icons/`.
 * Per le app non coperte direttamente da un asset dedicato, `AppIcon` applica
 * il trattamento procedurale Dark Chrome AMOLED su base nera #000000.
 */

const CHROME_ICON_SLUGS = {
  amazon: '/assets/chrome-icons/amazon.jpg',
  calendar: '/assets/chrome-icons/calendar.jpg',
  camera: '/assets/chrome-icons/camera.jpg',
  chatgpt: '/assets/chrome-icons/chatgpt.jpg',
  chess: '/assets/chrome-icons/chess.jpg',
  chrome: '/assets/chrome-icons/chrome.jpg',
  clock: '/assets/chrome-icons/clock.jpg',
  contacts: '/assets/chrome-icons/contacts.jpg',
  discord: '/assets/chrome-icons/discord.jpg',
  drive: '/assets/chrome-icons/drive.jpg',
  flipkart: '/assets/chrome-icons/flipkart.jpg',
  folder: '/assets/chrome-icons/folder.jpg',
  gallery: '/assets/chrome-icons/gallery.jpg',
  gemini: '/assets/chrome-icons/gemini.jpg',
  github: '/assets/chrome-icons/github.jpg',
  gmail: '/assets/chrome-icons/gmail.jpg',
  grok: '/assets/chrome-icons/grok.jpg',
  instagram: '/assets/chrome-icons/instagram.jpg',
  linkedin: '/assets/chrome-icons/linkedin.jpg',
  maps: '/assets/chrome-icons/maps.jpg',
  messages: '/assets/chrome-icons/messages.jpg',
  netflix: '/assets/chrome-icons/netflix.jpg',
  phone: '/assets/chrome-icons/phone.jpg',
  photos: '/assets/chrome-icons/photos.jpg',
  pinterest: '/assets/chrome-icons/pinterest.jpg',
  playStore: '/assets/chrome-icons/play-store.jpg',
  reddit: '/assets/chrome-icons/reddit.jpg',
  settings: '/assets/chrome-icons/settings.jpg',
  sheets: '/assets/chrome-icons/sheets.jpg',
  snapchat: '/assets/chrome-icons/snapchat.jpg',
  spotify: '/assets/chrome-icons/spotify.jpg',
  ted: '/assets/chrome-icons/ted.jpg',
  telegram: '/assets/chrome-icons/telegram.jpg',
  threads: '/assets/chrome-icons/threads.jpg',
  weather: '/assets/chrome-icons/weather.jpg',
  whatsapp: '/assets/chrome-icons/whatsapp.jpg',
  youtubeMusic: '/assets/chrome-icons/youtube-music.jpg',
  youtube: '/assets/chrome-icons/youtube.jpg',
} as const;

const CHROME_APP_MATCHERS: Array<[RegExp, string]> = [
  [/youtube\s*music|yt\s*music/, CHROME_ICON_SLUGS.youtubeMusic],
  [/youtube/, CHROME_ICON_SLUGS.youtube],
  [/spotify/, CHROME_ICON_SLUGS.spotify],
  [/github/, CHROME_ICON_SLUGS.github],
  [/google\s*chrome|\bchrome\b/, CHROME_ICON_SLUGS.chrome],
  [/gmail|google\s*mail/, CHROME_ICON_SLUGS.gmail],
  [/chatgpt|openai/, CHROME_ICON_SLUGS.chatgpt],
  [/gemini/, CHROME_ICON_SLUGS.gemini],
  [/grok/, CHROME_ICON_SLUGS.grok],
  [/whatsapp/, CHROME_ICON_SLUGS.whatsapp],
  [/telegram/, CHROME_ICON_SLUGS.telegram],
  [/instagram/, CHROME_ICON_SLUGS.instagram],
  [/discord/, CHROME_ICON_SLUGS.discord],
  [/reddit/, CHROME_ICON_SLUGS.reddit],
  [/pinterest/, CHROME_ICON_SLUGS.pinterest],
  [/threads/, CHROME_ICON_SLUGS.threads],
  [/snapchat/, CHROME_ICON_SLUGS.snapchat],
  [/linkedin/, CHROME_ICON_SLUGS.linkedin],
  [/netflix/, CHROME_ICON_SLUGS.netflix],
  [/amazon/, CHROME_ICON_SLUGS.amazon],
  [/google\s*drive|\bdrive\b/, CHROME_ICON_SLUGS.drive],
  [/google\s*sheets|\bsheets\b|numbers/, CHROME_ICON_SLUGS.sheets],
  [/google\s*maps|\bmaps\b|mappe/, CHROME_ICON_SLUGS.maps],
  [/messages|messaggi|imessage/, CHROME_ICON_SLUGS.messages],
  [/calendar|calendario/, CHROME_ICON_SLUGS.calendar],
  [/system\s*settings|impostazioni\s*di\s*sistema|\bsettings\b|impostazioni/, CHROME_ICON_SLUGS.settings],
  [/clock|orologio/, CHROME_ICON_SLUGS.clock],
  [/contacts|contatti/, CHROME_ICON_SLUGS.contacts],
  [/photos|foto/, CHROME_ICON_SLUGS.photos],
  [/weather|meteo/, CHROME_ICON_SLUGS.weather],
  [/camera|photobooth|photo\s*booth/, CHROME_ICON_SLUGS.camera],
  [/facetime|phone|telefono/, CHROME_ICON_SLUGS.phone],
  [/chess|scacchi/, CHROME_ICON_SLUGS.chess],
  [/finder|folder|cartella/, CHROME_ICON_SLUGS.folder],
  [/app\s*store|play\s*store/, CHROME_ICON_SLUGS.playStore],
  [/gallery|galleria/, CHROME_ICON_SLUGS.gallery],
  [/flipkart/, CHROME_ICON_SLUGS.flipkart],
  [/\bted\b/, CHROME_ICON_SLUGS.ted],
];

/**
 * Restituisce il percorso dell'icona Dark Chrome AMOLED dedicata se disponibile,
 * altrimenti `null` (attivando il trattamento procedurale Dark Chrome).
 */
export function resolveChromeIconPath(appName: string): string | null {
  const normalized = appName.trim().toLowerCase();
  if (!normalized) return null;
  for (const [pattern, assetPath] of CHROME_APP_MATCHERS) {
    if (pattern.test(normalized)) {
      return assetPath;
    }
  }
  return null;
}

export const CHROME_ICON_COVERAGE_COUNT = Object.keys(CHROME_ICON_SLUGS).length;
