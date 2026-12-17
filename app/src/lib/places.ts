import * as Location from 'expo-location';

import type { LatLng } from './types';

export type Place = LatLng & { label?: string };

const COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

function valid(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/** Pulls a coordinate out of any of the Google Maps link shapes we have seen. */
function coordsFromMapsUrl(url: string): LatLng | null {
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // pinned place in the data blob (most precise)
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /\/(?:search|place|dir)\/(-?\d+(?:\.\d+)?),(?:\s|\+|%20)*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/, // map viewport centre (fallback)
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (valid(lat, lng)) return { latitude: lat, longitude: lng };
    }
  }
  return null;
}

/** Place name from a /maps/place/<name>/ link, for geocoding when the link has no coordinate. */
function nameFromMapsUrl(url: string): string | null {
  const m = url.match(/\/maps\/place\/([^/@?]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

/** Short share links (maps.app.goo.gl, goo.gl/maps) redirect to the full URL. */
async function expandShortLink(url: string): Promise<string> {
  try {
    const res = await fetch(url, { method: 'GET', redirect: 'follow' });
    return res.url || url;
  } catch {
    return url;
  }
}

async function geocode(query: string): Promise<Place | null> {
  const [hit] = await Location.geocodeAsync(query);
  if (!hit || !valid(hit.latitude, hit.longitude)) return null;
  return { latitude: hit.latitude, longitude: hit.longitude, label: query };
}

/**
 * Turns whatever the user pasted into a map position:
 *  - "17.3850, 78.4867"
 *  - a Google Maps link (full or maps.app.goo.gl share link)
 *  - a place name or address ("Freedom Ghat, Rishikesh")
 */
export async function resolvePlace(input: string): Promise<Place | null> {
  const raw = input.trim();
  if (!raw) return null;

  const c = raw.match(COORD);
  if (c) {
    const lat = Number(c[1]);
    const lng = Number(c[2]);
    return valid(lat, lng) ? { latitude: lat, longitude: lng } : null;
  }

  if (/^https?:\/\//i.test(raw)) {
    let url = raw;
    if (/goo\.gl\//i.test(url)) url = await expandShortLink(url);
    const fromUrl = coordsFromMapsUrl(url);
    if (fromUrl) return fromUrl;
    const name = nameFromMapsUrl(url);
    return name ? geocode(name) : null;
  }

  return geocode(raw);
}

/** Plus codes ("4CGH+2M") and bare house numbers aren't names anyone would recognise. */
const isName = (s: string | null | undefined): s is string => !!s && s.length >= 3 && !/^[\d\s/,.-]+$/.test(s) && !/^[A-Z0-9]{4,}\+/.test(s);

export type Named = { city: string | null; locality: string | null; landmark: string | null };

/** Best-effort names for a point. Everything is null when the phone is offline or the place is unknown. */
export async function describe(p: LatLng): Promise<Named> {
  try {
    const [a] = await Location.reverseGeocodeAsync(p);
    const city = [a?.city, a?.subregion, a?.region].find(isName) ?? null;
    const locality = isName(a?.district) && a.district !== city ? a.district : null;
    const landmark = [a?.name, a?.street].find((n) => isName(n) && n !== city) ?? locality;
    return { city, locality, landmark };
  } catch {
    return { city: null, locality: null, landmark: null };
  }
}
