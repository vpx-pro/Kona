import { GET_KONA_URL } from './theme';

/** The text people paste into WhatsApp to get a spot cleaned. */
export function spotMessage(s: { title: string; city: string; lat: number; lng: number; description?: string | null }): string {
  return (
    `This spot needs cleaning 🚯\n\n${s.title}, ${s.city}` +
    (s.description ? `\n“${s.description}”` : '') +
    `\n📍 https://maps.google.com/?q=${s.lat},${s.lng}\n\nJoin Kona to help clean it: ${GET_KONA_URL}\n#LeaveCleaner #HarKonaSaaf`
  );
}
