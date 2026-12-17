import { boxAround, type Area } from './area';
import { supabase } from './supabase';
import { NEAR_KM } from './theme';
import type { Group, Impact, KonaEvent, LatLng, Spot } from './types';

/** Spots around a point, nearest first. Throws when offline, so callers don't mistake that for "none". */
export async function spotsNear(p: LatLng): Promise<Spot[]> {
  const { data, error } = await supabase.rpc('spots_nearby', { p_lat: p.latitude, p_lng: p.longitude, p_radius_km: NEAR_KM });
  if (error) throw error;
  return (data as Spot[] | null) ?? [];
}

/** Open cleanups around a point. Matched by position, not by the typed city name. */
export async function cleanupsNear(p: LatLng): Promise<KonaEvent[]> {
  const b = boxAround(p);
  const { data, error } = await supabase
    .from('events_view')
    .select('*')
    .in('status', ['scheduled', 'live'])
    .gte('ends_at', new Date().toISOString())
    .gte('lat', b.south)
    .lte('lat', b.north)
    .gte('lng', b.west)
    .lte('lng', b.east)
    .order('starts_at')
    .limit(100);
  if (error) throw error;
  return (data as KonaEvent[] | null) ?? [];
}

/** Totals around a point, or null when they can't be loaded. */
export async function impactNear(p: LatLng): Promise<Impact | null> {
  const { data, error } = await supabase.rpc('impact_nearby', { p_lat: p.latitude, p_lng: p.longitude, p_radius_km: NEAR_KM });
  return error ? null : (data as Impact);
}

/** Groups only store a city name, so they are matched on that. */
export async function groupsIn(area: Area): Promise<Group[]> {
  const { data, error } = await supabase.from('groups_view').select('*').ilike('city', area.city).order('name').limit(20);
  if (error) throw error;
  return (data as Group[] | null) ?? [];
}
