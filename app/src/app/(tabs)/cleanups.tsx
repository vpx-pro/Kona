import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';

import { EventCard } from '@/components/EventCard';
import { Chip, Empty, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useGroup } from '@/lib/groups';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/lib/theme';
import type { KonaEvent } from '@/lib/types';

type Scope = 'city' | 'group' | 'all';

function upcomingQuery(scope: Scope, city: string | null | undefined, groupId: string | null | undefined) {
  let q = supabase
    .from('events_view')
    .select('*')
    .in('status', ['scheduled', 'live'])
    .gte('ends_at', new Date().toISOString())
    .order('starts_at')
    .limit(100);
  if (scope === 'group' && groupId) q = q.eq('group_id', groupId);
  else if (scope === 'city' && city) q = q.ilike('city', city);
  return q;
}

export default function Cleanups() {
  const { session, profile, isAdmin } = useAuth();
  const [mine, setMine] = useState<KonaEvent[]>([]);
  const [upcoming, setUpcoming] = useState<KonaEvent[]>([]);
  const [scopeChoice, setScopeChoice] = useState<Scope>('city');
  const group = useGroup(profile?.group_id);
  // Only superadmins can look beyond their own city; the group scope needs a group.
  const scope: Scope = scopeChoice === 'all' && !isAdmin ? 'city' : scopeChoice === 'group' && !group ? 'city' : scopeChoice;
  const showAll = scope === 'all';
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const uid = session?.user.id;
  const city = profile?.city;
  const groupId = group?.id;

  const load = useCallback(async () => {
    if (!uid) return;
    setNow(Date.now());
    const { data: parts } = await supabase.from('event_participants').select('event_id').eq('user_id', uid);
    const myIds = (parts ?? []).map((p) => p.event_id);

    const [{ data: my }, { data: open }] = await Promise.all([
      myIds.length
        ? supabase.from('events_view').select('*').in('id', myIds).order('starts_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      upcomingQuery(scope, city, groupId),
    ]);
    const mineList = (my as KonaEvent[]) ?? [];
    setMine(mineList);
    setUpcoming(((open as KonaEvent[]) ?? []).filter((e) => !myIds.includes(e.id)));
  }, [uid, city, scope, groupId]);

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
    {
      title:
        scope === 'group' && group ? `Upcoming with ${group.name}` : profile?.city && !showAll ? `Upcoming in ${profile.city}` : 'Upcoming everywhere',
      data: upcoming,
    },
    { title: 'Past', data: pastMine },
  ].filter((s) => s.data.length > 0 || s.title.startsWith('Upcoming'));

  return (
    <SectionList
      sections={sections}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        profile?.city && (isAdmin || group) ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Chip label={profile.city} active={scope === 'city'} onPress={() => setScopeChoice('city')} />
            {group && <Chip label={group.name} active={scope === 'group'} onPress={() => setScopeChoice('group')} />}
            {isAdmin && <Chip label="All cities" active={scope === 'all'} onPress={() => setScopeChoice('all')} />}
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
