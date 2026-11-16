import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';

import { EventCard } from '@/components/EventCard';
import { Chip, Empty, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/lib/theme';
import type { KonaEvent } from '@/lib/types';

function upcomingQuery(city: string | null | undefined) {
  let q = supabase
    .from('events_view')
    .select('*')
    .in('status', ['scheduled', 'live'])
    .gte('ends_at', new Date().toISOString())
    .order('starts_at')
    .limit(100);
  if (city) q = q.ilike('city', city);
  return q;
}

export default function Cleanups() {
  const { session, profile, isAdmin } = useAuth();
  const [mine, setMine] = useState<KonaEvent[]>([]);
  const [upcoming, setUpcoming] = useState<KonaEvent[]>([]);
  const [cityOnly, setCityOnly] = useState(true);
  // Only superadmins can look beyond their own city.
  const showAll = isAdmin && !cityOnly;
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const uid = session?.user.id;
  const city = showAll ? undefined : profile?.city;

  const load = useCallback(async () => {
    if (!uid) return;
    setNow(Date.now());
    const { data: parts } = await supabase.from('event_participants').select('event_id').eq('user_id', uid);
    const myIds = (parts ?? []).map((p) => p.event_id);

    const [{ data: my }, { data: open }] = await Promise.all([
      myIds.length
        ? supabase.from('events_view').select('*').in('id', myIds).order('starts_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      upcomingQuery(city),
    ]);
    const mineList = (my as KonaEvent[]) ?? [];
    setMine(mineList);
    setUpcoming(((open as KonaEvent[]) ?? []).filter((e) => !myIds.includes(e.id)));
  }, [uid, city]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Past = closed, or more than 2 h after the end (check-out has closed).
  const isPast = (e: KonaEvent) =>
    e.status === 'completed' || e.status === 'cancelled' || new Date(e.ends_at).getTime() < now - 2 * 3600 * 1000;
  const activeMine = mine.filter((e) => !isPast(e));
  const pastMine = mine.filter(isPast);

  const sections = [
    { title: 'Your cleanups', data: activeMine },
    { title: profile?.city && !showAll ? `Upcoming in ${profile.city}` : 'Upcoming everywhere', data: upcoming },
    { title: 'Past', data: pastMine },
  ].filter((s) => s.data.length > 0 || s.title.startsWith('Upcoming'));

  return (
    <SectionList
      sections={sections}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        profile?.city && isAdmin ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Chip label={profile.city} active={cityOnly} onPress={() => setCityOnly(true)} />
            <Chip label="All cities" active={!cityOnly} onPress={() => setCityOnly(false)} />
          </View>
        ) : undefined
      }
      renderSectionHeader={({ section }) => <Text style={[text.h2, { marginTop: spacing.lg }]}>{section.title}</Text>}
      renderItem={({ item }) => <EventCard event={item} showSpot />}
      renderSectionFooter={({ section }) =>
        section.data.length === 0 ? (
          <Empty icon="calendar-outline" title="No cleanups planned yet" body="Open a spot on the map and organize one — it takes a minute." />
        ) : null
      }
      SectionSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
    />
  );
}
