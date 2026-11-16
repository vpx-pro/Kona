import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SpotShape } from '@/components/SpotShape';
import { SpotCard } from '@/components/SpotCard';
import { Empty } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getRoughPosition } from '@/lib/location';
import { supabase } from '@/lib/supabase';
import { MAP_PROVIDER } from '@/lib/maps';
import { colors, formatSize, MUMBAI, radius, spacing } from '@/lib/theme';
import type { Spot } from '@/lib/types';

const RADIUS_KM = 25;

export default function Explore() {
  const { isAdmin } = useAuth();
  const mapRef = useRef<MapView>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [center, setCenter] = useState(MUMBAI);
  const [view, setView] = useState<'map' | 'list'>('map');
  // Superadmins can switch from the 25 km neighbourhood to every spot in the country.
  const [scope, setScope] = useState<'nearby' | 'all'>('nearby');
  const showAll = isAdmin && scope === 'all';

  const load = useCallback(
    async (lat: number, lng: number) => {
      if (showAll) {
        const { data } = await supabase.rpc('admin_spots_all');
        const all = (data as Spot[] | null) ?? [];
        setSpots(all);
        if (all.length) {
          mapRef.current?.fitToCoordinates(
            all.map((s) => ({ latitude: s.lat, longitude: s.lng })),
            { edgePadding: { top: 120, right: 60, bottom: 120, left: 60 }, animated: true },
          );
        }
        return;
      }
      const { data } = await supabase.rpc('spots_nearby', { p_lat: lat, p_lng: lng, p_radius_km: RADIUS_KM });
      setSpots((data as Spot[] | null) ?? []);
    },
    [showAll],
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      getRoughPosition()
        .then((pos) => {
          if (!alive) return;
          const c = pos ? { latitude: pos.lat, longitude: pos.lng } : MUMBAI;
          setCenter(c);
          load(c.latitude, c.longitude);
        })
        .catch(() => load(MUMBAI.latitude, MUMBAI.longitude));
      return () => {
        alive = false;
      };
    }, [load]),
  );

  const initialRegion: Region = { ...center, latitudeDelta: 0.12, longitudeDelta: 0.12 };

  return (
    <View style={{ flex: 1 }}>
      {view === 'map' ? (
        <MapView
          ref={mapRef}
          provider={MAP_PROVIDER}
          style={StyleSheet.absoluteFill}
          initialRegion={initialRegion}
          showsUserLocation
          showsMyLocationButton={false}
          onRegionChangeComplete={(r, details) => {
            // Refetch when the user pans far from what we loaded (not needed when everything is shown).
            if (details?.isGesture && !showAll) load(r.latitude, r.longitude);
          }}
        >
          {spots.map((s) => (
            <SpotShape key={`shape-${s.id}`} spot={s} onPress={() => router.push(`/spot/${s.id}`)} />
          ))}
          {spots.map((s) => (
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
      ) : (
        <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
          <FlatList
            data={spots}
            keyExtractor={(s) => s.id}
            contentContainerStyle={{ padding: spacing.lg, paddingTop: 72, gap: spacing.md }}
            renderItem={({ item }) => <SpotCard spot={item} />}
            ListEmptyComponent={
              <Empty
                icon="leaf"
                title={showAll ? 'No spots yet' : 'No spots nearby yet'}
                body="Be the first — tap Spot to register an area that needs cleaning."
              />
            }
          />
        </SafeAreaView>
      )}

      <SafeAreaView edges={['top']} style={styles.topBar} pointerEvents="box-none">
        <View style={styles.toggle}>
          {(['map', 'list'] as const).map((v) => (
            <Pressable key={v} onPress={() => setView(v)} style={[styles.toggleBtn, view === v && styles.toggleActive]}>
              <Ionicons name={v === 'map' ? 'map' : 'list'} size={16} color={view === v ? '#fff' : colors.text} />
              <Text style={[styles.toggleText, view === v && { color: '#fff' }]}>{v === 'map' ? 'Map' : 'List'}</Text>
            </Pressable>
          ))}
        </View>
        {isAdmin && (
          <View style={styles.toggle}>
            {(['nearby', 'all'] as const).map((sc) => (
              <Pressable key={sc} onPress={() => setScope(sc)} style={[styles.toggleBtn, scope === sc && styles.toggleActive]}>
                <Ionicons name={sc === 'nearby' ? 'navigate' : 'globe'} size={16} color={scope === sc ? '#fff' : colors.text} />
                <Text style={[styles.toggleText, scope === sc && { color: '#fff' }]}>{sc === 'nearby' ? `${RADIUS_KM} km` : 'All'}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {view === 'map' && (
          <Pressable
            style={styles.locate}
            onPress={async () => {
              const pos = await getRoughPosition().catch(() => null);
              if (pos) mapRef.current?.animateToRegion({ latitude: pos.lat, longitude: pos.lng, latitudeDelta: 0.05, longitudeDelta: 0.05 });
            }}
          >
            <Ionicons name="locate" size={22} color={colors.primary} />
          </Pressable>
        )}
      </SafeAreaView>

      {view === 'map' && (
        <View style={styles.legend} pointerEvents="none">
          <Legend color={colors.spot.reported} label="Needs cleaning" />
          <Legend color={colors.spot.scheduled} label="Cleanup planned" />
          <Legend color={colors.spot.cleaned} label="Cleaned" />
        </View>
      )}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ fontSize: 12, color: colors.text }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg },
  toggle: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.pill, padding: 4, elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill },
  toggleActive: { backgroundColor: colors.primary },
  toggleText: { fontWeight: '700', color: colors.text },
  locate: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  legend: { position: 'absolute', bottom: spacing.lg, left: spacing.lg, backgroundColor: colors.card + 'EE', borderRadius: radius.md, padding: spacing.md, gap: 6 },
});
