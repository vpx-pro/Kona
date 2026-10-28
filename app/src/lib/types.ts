export type UserRole = 'spotter' | 'volunteer' | 'organizer' | 'partner' | 'admin';
export type SpotKind = 'perimeter' | 'path';
export type SpotStatus = 'reported' | 'scheduled' | 'cleaned';
export type EventStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';

export type LatLng = { latitude: number; longitude: number };

export type Profile = {
  id: string;
  full_name: string | null;
  city: string | null;
  phone: string | null;
  availability: string[];
  roles: UserRole[];
  avatar_path: string | null;
  onboarded: boolean;
  created_at: string;
};

type GeoJSON =
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'LineString'; coordinates: [number, number][] };

export type Spot = {
  id: string;
  created_by: string;
  created_by_name: string | null;
  title: string;
  description: string | null;
  city: string;
  kind: SpotKind;
  status: SpotStatus;
  path_buffer_m: number;
  size_m: number;
  geojson: GeoJSON;
  lat: number;
  lng: number;
  created_at: string;
  cover_photo_path: string | null;
  photo_count: number;
};

export type KonaEvent = {
  id: string;
  spot_id: string;
  organizer_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  meeting_point: string | null;
  max_volunteers: number;
  joined_count: number;
  status: EventStatus;
  before_photo_path: string | null;
  before_photo_at: string | null;
  after_photo_path: string | null;
  after_photo_at: string | null;
  waste_kg: number | null;
  waste_bags: number | null;
  created_at: string;
  spot_title: string;
  city: string;
  spot_kind: SpotKind;
  lat: number;
  lng: number;
  organizer_name: string | null;
};

export type Participation = {
  event_id: string;
  user_id: string;
  joined_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  minutes: number | null;
};

export type VolunteerHours = {
  user_id: string;
  cleanups: number;
  verified_minutes: number;
  pending_minutes: number;
  team_kg: number;
};

/** GeoJSON [lng, lat] pairs → map coordinates. Drops the closing point of a polygon ring. */
export function spotCoordinates(spot: Pick<Spot, 'geojson'>): LatLng[] {
  const g = spot.geojson;
  const pairs = g.type === 'Polygon' ? g.coordinates[0].slice(0, -1) : g.coordinates;
  return pairs.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
}

export function toGeoJsonCoords(points: LatLng[]): [number, number][] {
  return points.map((p) => [p.longitude, p.latitude]);
}
