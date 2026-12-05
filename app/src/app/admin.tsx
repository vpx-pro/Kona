import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';

import { SpotCard } from '@/components/SpotCard';
import { Button, Chip, Empty, text } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, formatHours, spacing } from '@/lib/theme';
import type { Spot, SpotStatus } from '@/lib/types';

type Overview = {
  spots: number;
  spots_reported: number;
  spots_scheduled: number;
  spots_cleaned: number;
  cities: number;
  events_upcoming: number;
  events_completed: number;
  events_cancelled: number;
  volunteers: number;
  verified_minutes: number;
  waste_kg: number;
  groups: number;
};

const FILTERS: { key: SpotStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'reported', label: 'Needs cleaning' },
  { key: 'scheduled', label: 'Planned' },
  { key: 'cleaned', label: 'Cleaned' },
];

/** Superadmin view: every spot in every city, plus headline numbers. */
export default function Admin() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [filter, setFilter] = useState<SpotStatus | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [{ data: ov }, { data: all }] = await Promise.all([supabase.rpc('admin_overview'), supabase.rpc('admin_spots_all')]);
    setOverview((ov as Overview | null) ?? null);
    setSpots((all as Spot[] | null) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const shown = filter === 'all' ? spots : spots.filter((s) => s.status === filter);
  const byCity = new Map<string, Spot[]>();
  for (const s of shown) {
    const key = s.city.trim() || 'Unknown city';
    byCity.set(key, [...(byCity.get(key) ?? []), s]);
  }
  const sections = [...byCity.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([city, data]) => ({ title: `${city} · ${data.length}`, data }));

  return (
    <SectionList
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(s) => s.id}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.lg }}>
          {overview && (
            <View style={{ gap: spacing.sm }}>
              <View style={styles.row}>
                <Stat value={String(overview.spots)} label={`Spots · ${overview.cities} ${overview.cities === 1 ? 'city' : 'cities'}`} />
                <Stat value={String(overview.spots_reported)} label="Need cleaning" color={colors.spot.reported} />
                <Stat value={String(overview.spots_cleaned)} label="Cleaned" color={colors.spot.cleaned} />
              </View>
              <View style={styles.row}>
                <Stat value={String(overview.events_upcoming)} label="Upcoming cleanups" />
                <Stat value={String(overview.events_completed)} label="Completed" />
                <Stat value={String(overview.events_cancelled)} label="Lapsed" color={colors.muted} />
              </View>
              <View style={styles.row}>
                <Stat value={String(overview.volunteers)} label="Volunteers" />
                <Stat value={formatHours(overview.verified_minutes)} label="Verified hours" />
                <Stat value={`${Math.round(Number(overview.waste_kg))} kg`} label="Collected" />
              </View>
            </View>
          )}
          <Button
            title={`Volunteer groups${overview ? ` · ${overview.groups}` : ''}`}
            icon="people-circle-outline"
            variant="secondary"
            onPress={() => router.push('/groups')}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </View>
        </View>
      }
      renderSectionHeader={({ section }) => <Text style={[text.h2, { marginTop: spacing.md }]}>{section.title}</Text>}
      renderItem={({ item }) => <SpotCard spot={item} />}
      ListEmptyComponent={<Empty icon="leaf" title="No spots yet" body="Nothing matches this filter." />}
      SectionSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
    />
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 16, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
});
