import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AreaPill, ChooseAreaScreen } from '@/components/AreaPicker';
import { STATUS_LABEL } from '@/components/SpotCard';
import { SpotShape } from '@/components/SpotShape';
import { Chip, Empty, text } from '@/components/ui';
import { useArea, type Area } from '@/lib/area';
import { useAuth } from '@/lib/auth';
import { distanceKm, getRoughPosition } from '@/lib/location';
import { MAP_PROVIDER } from '@/lib/maps';
import { spotsNear } from '@/lib/nearby';
import { usePhotoUrl } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { colors, formatDistance, formatSize, radius, spacing } from '@/lib/theme';
import type { LatLng, Spot, SpotStatus } from '@/lib/types';

const FILTERS: { status: SpotStatus; label: (n: number) => string }[] = [
  { status: 'reported', label: (n) => `${n} ${n === 1 ? 'needs' : 'need'} cleaning` },
  { status: 'scheduled', label: (n) => `${n} planned` },
  { status: 'cleaned', label: (n) => `${n} cleaned` },
];

export default function MapTab() {
  const { area, loading } = useArea();
  if (loading) return <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />;
  // A new area starts clean, so one city's spots never show under another's name.
  return area ? <SpotMap key={area.label} area={area} /> : <ChooseAreaScreen />;
}

function SpotMap({ area }: { area: Area }) {
  const { isAdmin } = useAuth();
  const mapRef = useRef<MapView>(null);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<SpotStatus | null>(null);
  // Superadmins can switch from the neighbourhood to every spot in the country.
  const [everywhere, setEverywhere] = useState(false);
  const showAll = isAdmin && everywhere;
  const centre = useRef<LatLng>(area);

  const load = useCallback(
    async (p: LatLng) => {
      centre.current = p;
      try {
        if (showAll) {
          const { data, error } = await supabase.rpc('admin_spots_all');
          if (error) throw error;
          const all = (data as Spot[] | null) ?? [];
          setSpots(all);
          if (all.length) {
            mapRef.current?.fitToCoordinates(all.map((s) => ({ latitude: s.lat, longitude: s.lng })), {
              edgePadding: { top: 120, right: 60, bottom: 60, left: 60 },
              animated: true,
            });
          }
        } else {
          const near = await spotsNear(p);
          // A slower answer for somewhere the map has already left is dropped.
          if (centre.current === p) setSpots(near);
        }
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
    [showAll],
  );

  useEffect(() => {
    mapRef.current?.animateToRegion({ latitude: area.latitude, longitude: area.longitude, latitudeDelta: 0.06, longitudeDelta: 0.06 });
    centre.current = area;
  }, [area]);

  useFocusEffect(
    useCallback(() => {
      load(area);
    }, [load, area]),
  );

  const all = spots ?? [];
  const shown = filter ? all.filter((s) => s.status === filter) : all;

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={{ flex: 1 }}>
        <MapView
          ref={mapRef}
          provider={MAP_PROVIDER}
          style={StyleSheet.absoluteFill}
          initialRegion={{ latitude: area.latitude, longitude: area.longitude, latitudeDelta: 0.06, longitudeDelta: 0.06 }}
          showsUserLocation
          showsMyLocationButton={false}
          toolbarEnabled={false}
          onRegionChangeComplete={(r, details) => {
            // Refetch when the person pans to somewhere new (not needed when everything is shown).
            if (details?.isGesture && !showAll) load({ latitude: r.latitude, longitude: r.longitude });
          }}
        >
          {shown.map((s) => (
            <SpotShape key={`shape-${s.id}`} spot={s} onPress={() => router.push(`/spot/${s.id}`)} />
          ))}
          {shown.map((s) => (
            <Marker
              key={`pin-${s.id}`}
              coordinate={{ latitude: s.lat, longitude: s.lng }}
              pinColor={colors.spot[s.status]}
              title={s.title}
              description={`${formatSize(s.kind, s.size_m)} · tap to open`}
              onCalloutPress={() => router.push(`/spot/${s.id}`)}
            />
          ))}
        </MapView>
        <SafeAreaView edges={['top']} style={styles.topBar} pointerEvents="box-none">
          <AreaPill floating />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to my location"
            style={styles.locate}
            onPress={async () => {
              const pos = await getRoughPosition().catch(() => null);
              const p = pos ? { latitude: pos.lat, longitude: pos.lng } : area;
              mapRef.current?.animateToRegion({ ...p, latitudeDelta: 0.03, longitudeDelta: 0.03 });
              if (!showAll) load(p);
            }}
          >
            <Ionicons name="locate" size={22} color={colors.primary} />
          </Pressable>
        </SafeAreaView>
      </View>

      <View style={styles.sheet}>
        <Text style={[text.h2, { paddingHorizontal: spacing.lg }]}>
          {spots === null ? 'Looking around…' : showAll ? `${all.length} spots everywhere` : `${all.length} ${all.length === 1 ? 'corner' : 'corners'} near here`}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.filters}>
          <Chip label="All" active={filter === null} onPress={() => setFilter(null)} />
          {FILTERS.map((f) => {
            const n = all.filter((s) => s.status === f.status).length;
            return n > 0 || filter === f.status ? (
              <Chip key={f.status} label={f.label(n)} active={filter === f.status} onPress={() => setFilter(filter === f.status ? null : f.status)} />
            ) : null;
          })}
          {isAdmin && <Chip label="All cities" active={everywhere} onPress={() => setEverywhere(!everywhere)} />}
        </ScrollView>
        <FlatList
          data={shown}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}
          renderItem={({ item }) => <SpotRow spot={item} from={area} />}
          ListEmptyComponent={
            failed ? (
              <Empty icon="cloud-offline-outline" title="Couldn’t load spots" body="Check your connection, then move the map to try again." />
            ) : spots === null ? undefined : (
              <Empty icon="leaf" title="Nothing spotted here yet" body="Seen a mess? Tap Spot and be the first." />
            )
          }
        />
      </View>
    </View>
  );
}

function SpotRow({ spot, from }: { spot: Spot; from: LatLng }) {
  const cover = usePhotoUrl(spot.cover_photo_path);
  const action = spot.status === 'reported' ? 'Organize' : 'View';
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/spot/${spot.id}`)} style={styles.row}>
      {cover ? <Image source={cover} style={styles.photo} contentFit="cover" /> : <View style={[styles.photo, { backgroundColor: colors.border }]} />}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.name} numberOfLines={1}>{spot.title}</Text>
        <View style={styles.meta}>
          <View style={[styles.dot, { backgroundColor: colors.spot[spot.status] }]} />
          <Text style={text.muted}>
            {STATUS_LABEL[spot.status]}, {formatDistance(distanceKm(from, { latitude: spot.lat, longitude: spot.lng }))}
          </Text>
        </View>
      </View>
      <Text style={styles.action}>{action}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  locate: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  sheet: { height: '42%', backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -24, paddingTop: spacing.lg, gap: spacing.md },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.border },
  photo: { width: 60, height: 60, borderRadius: radius.md },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  action: { fontSize: 14, fontWeight: '700', color: colors.primary },
});
