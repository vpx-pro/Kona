import { Polygon, Polyline } from 'react-native-maps';

import { colors } from '@/lib/theme';
import { spotCoordinates, type Spot } from '@/lib/types';

export function SpotShape({ spot, onPress }: { spot: Spot; onPress?: () => void }) {
  const coords = spotCoordinates(spot);
  const color = colors.spot[spot.status];
  if (spot.kind === 'perimeter') {
    return (
      <Polygon
        coordinates={coords}
        strokeColor={color}
        fillColor={color + '33'}
        strokeWidth={2}
        tappable={!!onPress}
        onPress={onPress}
      />
    );
  }
  return <Polyline coordinates={coords} strokeColor={color} strokeWidth={5} tappable={!!onPress} onPress={onPress} />;
}

/** Region that fits all points with some padding. */
export function regionFor(points: { latitude: number; longitude: number }[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.6, 0.003),
    longitudeDelta: Math.max((maxLng - minLng) * 1.6, 0.003),
  };
}
