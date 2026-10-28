import * as Location from 'expo-location';

export type Fix = { lat: number; lng: number; accuracy: number | null };

export async function ensureLocationPermission(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return true;
  const asked = await Location.requestForegroundPermissionsAsync();
  return asked.granted;
}

/** A fresh, high-accuracy GPS fix for check-in/out and photo pinning. */
export async function getFix(): Promise<Fix> {
  if (!(await ensureLocationPermission())) {
    throw new Error('Location permission is needed to confirm you are at the cleanup.');
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
    mayShowUserSettingsDialog: true,
  });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
}

/** Cheap, possibly-stale position for centering the map. */
export async function getRoughPosition(): Promise<Fix | null> {
  if (!(await ensureLocationPermission())) return null;
  const last = await Location.getLastKnownPositionAsync();
  const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
}
