import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';

import { AreaPill } from '@/components/AreaPicker';
import { EventCard } from '@/components/EventCard';
import { Chip, Empty, text } from '@/components/ui';
import { useArea, type Area } from '@/lib/area';
import { useAuth } from '@/lib/auth';
import { useGroup } from '@/lib/groups';
import { cleanupsNear } from '@/lib/nearby';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/lib/theme';
import type { KonaEvent } from '@/lib/types';

type Scope = 'near' | 'group' | 'all';

async function upcoming(scope: Scope, area: Area | null, groupId: string | null | undefined): Promise<KonaEvent[]> {
  // Near means near the area shown at the top, so it follows people when they travel.
  if (scope === 'near' && area) return cleanupsNear(area);
  let q = supabase
    .from('events_view')
    .select('*')
    .in('status', ['scheduled', 'live'])
    .gte('ends_at', new Date().toISOString())
    .order('starts_at')
    .limit(100);
  if (scope === 'group' && groupId) q = q.eq('group_id', groupId);
  const { data } = await q;
  return (data as KonaEvent[] | null) ?? [];
}

export default function Cleanups() {
  const { session, profile, isAdmin } = useAuth();
  const [mine, setMine] = useState<KonaEvent[]>([]);
  const [open, setOpen] = useState<KonaEvent[]>([]);
  const [scopeChoice, setScopeChoice] = useState<Scope>('near');
  const group = useGroup(profile?.group_id);
  // Only superadmins can look everywhere at once; the group scope needs a group.
  const scope: Scope = scopeChoice === 'all' && !isAdmin ? 'near' : scopeChoice === 'group' && !group ? 'near' : scopeChoice;
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const uid = session?.user.id;
  const { area } = useArea();
  const groupId = group?.id;

  const load = useCallback(async () => {
    if (!uid) return;
    setNow(Date.now());
    const { data: parts } = await supabase.from('event_participants').select('event_id').eq('user_id', uid);
    const myIds = (parts ?? []).map((p) => p.event_id);

    const [{ data: my }, found] = await Promise.all([
      myIds.length
        ? supabase.from('events_view').select('*').in('id', myIds).order('starts_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      upcoming(scope, area, groupId).catch(() => []),
    ]);
    const mineList = (my as KonaEvent[]) ?? [];
    setMine(mineList);
    setOpen(found.filter((e) => !myIds.includes(e.id)));
  }, [uid, area, scope, groupId]);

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
        scope === 'group' && group ? `Upcoming with ${group.name}` : scope === 'near' && area ? `Upcoming near ${area.city}` : 'Upcoming everywhere',
      data: open,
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
        <View style={{ gap: spacing.sm }}>
          <AreaPill />
          {(isAdmin || group) && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Chip label="Near me" active={scope === 'near'} onPress={() => setScopeChoice('near')} />
              {group && <Chip label={group.name} active={scope === 'group'} onPress={() => setScopeChoice('group')} />}
              {isAdmin && <Chip label="All cities" active={scope === 'all'} onPress={() => setScopeChoice('all')} />}
            </View>
          )}
        </View>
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
