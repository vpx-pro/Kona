import * as Location from 'expo-location';

import type { LatLng } from './types';

export type Fix = { lat: number; lng: number; accuracy: number | null };

/** May show the system pop-up. Call it only when the person has just tapped something that needs location. */
export async function ensureLocationPermission(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return true;
  const asked = await Location.requestForegroundPermissionsAsync();
  return asked.granted;
}

/** Never shows the pop-up. */
export async function hasLocationPermission(): Promise<boolean> {
  return (await Location.getForegroundPermissionsAsync()).granted;
}

/** A fresh, high-accuracy GPS fix for check-in/out and photo pinning. */
export async function getFix(): Promise<Fix> {
  if (!(await ensureLocationPermission())) {
    throw new Error('Location permission is needed to confirm you are at the spot.');
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
    mayShowUserSettingsDialog: true,
  });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
}

const RECENT_MS = 2 * 60 * 1000;

/**
 * Cheap position for centring things. Returns null instead of asking when location isn't allowed.
 * `fresh` skips the phone's remembered position, for when someone asks where they are right now.
 */
export async function getRoughPosition({ fresh = false } = {}): Promise<Fix | null> {
  if (!(await hasLocationPermission())) return null;
  // An old fix can be from another city, so only a recent one counts.
  const last = fresh ? null : await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS });
  const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
}

/** Straight-line distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
