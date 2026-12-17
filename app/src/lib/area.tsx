import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { cityIn, type City } from './cities';
import { distanceKm, ensureLocationPermission, getRoughPosition, type Fix } from './location';
import { describe, resolvePlace } from './places';
import { NEAR_KM } from './theme';
import type { LatLng } from './types';

/** The part of the world the whole app is showing: spots, cleanups, groups and totals. */
export type Area = LatLng & { city: string; label: string };

export const RISHIKESH: Area = { latitude: 30.1232, longitude: 78.3153, city: 'Rishikesh', label: 'Ram Jhula, Rishikesh' };

export const cityArea = (c: City): Area => ({ latitude: c.latitude, longitude: c.longitude, city: c.name, label: c.name });

type Saved = {
  area: Area;
  recent: Area[];
  /** Where the phone last was. Travelling is judged against this, not against a hand-picked area. */
  phone: LatLng | null;
};

type AreaState = {
  area: Area | null;
  recent: Area[];
  /** Set after Kona switched by itself because the phone is in a new city. */
  cameFrom: Area | null;
  loading: boolean;
  pick: (a: Area) => void;
  goBack: () => void;
  stay: () => void;
  /** Shows the system pop-up if needed. False when the person says no. */
  useMyLocation: () => Promise<boolean>;
  search: (text: string) => Promise<boolean>;
};

const KEY = 'kona.area.v1';
const AreaContext = createContext<AreaState | null>(null);

async function areaAt(p: LatLng, fallback?: string): Promise<Area> {
  const { city, locality } = await describe(p);
  const name = city ?? fallback ?? 'Your area';
  return { latitude: p.latitude, longitude: p.longitude, city: name, label: locality ? `${locality}, ${name}` : name };
}

const toPoint = (f: Fix): LatLng => ({ latitude: f.lat, longitude: f.lng });

export function AreaProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [cameFrom, setCameFrom] = useState<Area | null>(null);
  const [loading, setLoading] = useState(true);
  const savedRef = useRef<Saved | null>(null);

  const save = useCallback((next: Saved) => {
    savedRef.current = next;
    setSaved(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const show = useCallback(
    (area: Area, phone?: LatLng) => {
      const prev = savedRef.current;
      const recent = [area, ...(prev?.recent ?? []).filter((r) => r.label !== area.label)].slice(0, 4);
      save({ area, recent, phone: phone ?? prev?.phone ?? null });
    },
    [save],
  );

  /** Follows the phone without ever asking: does nothing unless location is already allowed. */
  const follow = useCallback(async () => {
    const fix = await getRoughPosition().catch(() => null);
    if (!fix) return;
    const here = toPoint(fix);
    const prev = savedRef.current;
    if (!prev) return show(await areaAt(here), here);

    const moved = prev.phone ? distanceKm(prev.phone, here) : distanceKm(prev.area, here);
    if (moved > NEAR_KM) {
      const next = await areaAt(here);
      const away = distanceKm(prev.area, here) > NEAR_KM;
      show(next, here);
      if (away) setCameFrom(prev.area);
    } else if (moved > 1 && distanceKm(prev.area, here) <= NEAR_KM) {
      show(await areaAt(here, prev.area.city), here); // same city, new neighbourhood
    }
  }, [show]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw && alive) {
          savedRef.current = JSON.parse(raw) as Saved;
          setSaved(savedRef.current);
          setLoading(false);
        }
      } catch {
        // Unreadable storage: start as if this were the first time.
      }
      await follow();
      if (alive) setLoading(false);
    })();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') follow();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [follow]);

  const value = useMemo<AreaState>(
    () => ({
      area: saved?.area ?? null,
      recent: saved?.recent ?? [],
      cameFrom,
      loading,
      pick: (a) => {
        setCameFrom(null);
        show(a);
      },
      goBack: () => {
        if (cameFrom) show(cameFrom);
        setCameFrom(null);
      },
      stay: () => setCameFrom(null),
      useMyLocation: async () => {
        if (!(await ensureLocationPermission())) return false;
        const fix = await getRoughPosition({ fresh: true });
        if (!fix) return false;
        setCameFrom(null);
        show(await areaAt(toPoint(fix)), toPoint(fix));
        return true;
      },
      search: async (query) => {
        // Place search needs location permission and internet; the built-in cities need neither.
        const place = await resolvePlace(query).catch(() => null);
        const city = cityIn(query);
        if (!place && !city) return false;
        setCameFrom(null);
        if (place) show(await areaAt(place, city?.name ?? query.trim()));
        else if (city) show(cityArea(city));
        return true;
      },
    }),
    [saved, cameFrom, loading, show],
  );

  return <AreaContext.Provider value={value}>{children}</AreaContext.Provider>;
}

export function useArea(): AreaState {
  const ctx = useContext(AreaContext);
  if (!ctx) throw new Error('useArea must be used inside AreaProvider');
  return ctx;
}

/** A lat/lng box around an area, for filtering rows that carry lat and lng. */
export function boxAround(a: LatLng, km = NEAR_KM) {
  const dLat = km / 111.32;
  const dLng = km / (111.32 * Math.cos((a.latitude * Math.PI) / 180));
  return { south: a.latitude - dLat, north: a.latitude + dLat, west: a.longitude - dLng, east: a.longitude + dLng };
}
