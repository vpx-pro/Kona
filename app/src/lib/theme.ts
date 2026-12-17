import type { WasteType } from './types';

export const colors = {
  primary: '#0F766E', // teal — water, cleanliness
  primaryDark: '#115E59',
  primaryDeep: '#0A5A53',
  primarySoft: '#CCFBF1',
  amber: '#FBBF24', // the one bright call to action on teal
  accent: '#F59E0B', // amber — action, energy
  bg: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  danger: '#DC2626',
  success: '#16A34A',
  spot: {
    reported: '#DC2626',
    scheduled: '#F59E0B',
    cleaned: '#16A34A',
  },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const MUMBAI = { latitude: 19.076, longitude: 72.8777 };
/** Spots, cleanups and totals count as "near" an area within this distance. */
export const NEAR_KM = 25;

// TODO before release: replace with the published pages.
export const PRIVACY_URL = 'https://vpx-pro.github.io/Kona/privacy.html';
export const TERMS_URL = 'https://vpx-pro.github.io/Kona/terms.html';
/** Where shared messages send people. Works before and after the Play Store launch. */
export const GET_KONA_URL = 'https://vpx-pro.github.io/Kona/';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=in.kona.app';

export function formatSize(kind: 'perimeter' | 'path', size: number): string {
  if (kind === 'path') return size >= 1000 ? `${(size / 1000).toFixed(1)} km path` : `${Math.round(size)} m path`;
  return size >= 10000 ? `${(size / 10000).toFixed(1)} ha area` : `${Math.round(size)} m² area`;
}

export const WASTE_LABEL: Record<WasteType, string> = {
  plastic: 'Plastic',
  mixed: 'Mixed garbage',
  building: 'Building waste',
  other: 'Other',
};

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

/** SocialCoins v1: 10 coins per verified hour; 15 coins (1.5 h) ≈ one ₹20 chai. Mirrors the SQL view. */
export const COINS_PER_HOUR = 10;
export const CHAI_COINS = 15;

export function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatWhen(startsAt: string, endsAt: string): string {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const day = s.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const t = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${t(s)} – ${t(e)}`;
}
