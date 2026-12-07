import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EventCard } from '@/components/EventCard';
import { Badge, Button, Card, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { leaveGroup, shareInvite } from '@/lib/groups';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, formatHours, radius, spacing } from '@/lib/theme';
import type { Group, GroupMember, GroupSummary, KonaEvent } from '@/lib/types';

/** A volunteer group's page: banner, impact, cleanups under its name, members. */
export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile, isAdmin, refreshProfile } = useAuth();
  const uid = session?.user.id;
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [summary, setSummary] = useState<GroupSummary | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [events, setEvents] = useState<KonaEvent[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [{ data: g }, { data: s }, { data: m }, { data: ev }] = await Promise.all([
      supabase.from('groups_view').select('*').eq('id', id).maybeSingle(),
      supabase.rpc('group_summary', { p_group_id: id }),
      supabase.rpc('group_members', { p_group_id: id }),
      supabase.from('events_view').select('*').eq('group_id', id).order('starts_at', { ascending: false }).limit(20),
    ]);
    setGroup((g as Group | null) ?? null);
    setSummary((s as GroupSummary | null) ?? null);
    setMembers((m as GroupMember[] | null) ?? []);
    setEvents((ev as KonaEvent[] | null) ?? []);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (group === undefined) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;
  if (group === null) return <Text style={[text.muted, { padding: spacing.lg }]}>This group no longer exists.</Text>;

  const isMember = profile?.group_id === group.id;
  const manages = isAdmin || (isMember && !!profile?.group_lead);
  const upcoming = events.filter((e) => e.status === 'scheduled' || e.status === 'live');
  const past = events.filter((e) => e.status === 'completed');

  async function act(fn: () => Promise<void>) {
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert('Hmm', errorMessage(e));
    }
  }

  function memberOptions(m: GroupMember) {
    if (!manages || m.user_id === uid) return;
    Alert.alert(m.full_name ?? 'Volunteer', undefined, [
      {
        text: m.group_lead ? 'Remove as lead' : 'Make group lead',
        onPress: () =>
          act(async () => {
            const { error } = await supabase.rpc('set_group_lead', { p_user_id: m.user_id, p_lead: !m.group_lead });
            if (error) throw error;
          }),
      },
      {
        text: 'Remove from group',
        style: 'destructive',
        onPress: () =>
          act(async () => {
            const { error } = await supabase.rpc('remove_group_member', { p_user_id: m.user_id });
            if (error) throw error;
          }),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const leave = () =>
    Alert.alert(`Leave ${group.name}?`, 'Your own hours and cleanups stay on your profile.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () =>
          act(async () => {
            await leaveGroup();
            await refreshProfile();
          }),
      },
    ]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () =>
            isMember || isAdmin ? (
              <Pressable onPress={() => shareInvite(group)} hitSlop={10} accessibilityLabel="Invite to group">
                <Ionicons name="share-social-outline" size={22} color={colors.primary} />
              </Pressable>
            ) : null,
        }}
      />

      <View style={styles.banner}>
        <Ionicons name="people-circle" size={44} color={colors.primary} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={text.h1}>{group.name}</Text>
          <Text style={text.muted}>
            {group.city} · {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
          </Text>
        </View>
      </View>
      {group.description && <Text style={text.body}>{group.description}</Text>}

      {summary && (
        <>
        <View style={styles.row}>
          <Stat value={formatHours(summary.verified_minutes)} label="Verified hours" big />
          <Stat value={String(summary.cleanups)} label="Cleanups done" />
          <Stat value={`${Math.round(Number(summary.waste_kg))} kg`} label="Collected" />
        </View>
        <Text style={text.muted}>🪙 {summary.coins ?? 0} SocialCoins earned together by members</Text>
        </>
      )}

      {isMember || isAdmin ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
          <Text style={[text.h3, { color: colors.primaryDark }]}>Join code · {group.join_code}</Text>
          <Text style={{ color: colors.primaryDark }}>
            Volunteers enter this code on their profile, or open the invite link. Share it in your WhatsApp group.
          </Text>
          <Button title="Invite volunteers" icon="logo-whatsapp" onPress={() => shareInvite(group)} />
        </Card>
      ) : (
        <Card>
          <Text style={text.h3}>Part of {group.name}?</Text>
          <Text style={text.muted}>Ask a group lead for the join code and enter it on your profile.</Text>
          <Button title="Enter a group code" variant="secondary" icon="key-outline" onPress={() => router.push('/profile/edit')} />
        </Card>
      )}

      {upcoming.length > 0 && (
        <View style={{ gap: spacing.md }}>
          <Text style={text.h2}>Upcoming cleanups</Text>
          {upcoming.map((e) => (
            <EventCard key={e.id} event={e} showSpot />
          ))}
        </View>
      )}

      <View style={{ gap: spacing.sm }}>
        <Text style={text.h2}>Members ({members.length})</Text>
        {manages && <Text style={text.muted}>Tap a member to make them a lead or remove them.</Text>}
        {members.map((m) => (
          <Pressable key={m.user_id} onPress={() => memberOptions(m)} disabled={!manages || m.user_id === uid} style={styles.memberRow}>
            <Ionicons name="person-circle-outline" size={28} color={m.group_lead ? colors.primary : colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName}>
                {m.full_name ?? 'Volunteer'}
                {m.user_id === uid ? ' (you)' : ''}
              </Text>
              <Text style={styles.small}>
                {m.cleanups} {m.cleanups === 1 ? 'cleanup' : 'cleanups'} · {formatHours(m.verified_minutes)}
              </Text>
            </View>
            {m.group_lead && <Badge label="Lead" color={colors.primary} />}
          </Pressable>
        ))}
      </View>

      {past.length > 0 && (
        <View style={{ gap: spacing.md }}>
          <Text style={text.h2}>Past cleanups</Text>
          {past.map((e) => (
            <EventCard key={e.id} event={e} showSpot />
          ))}
        </View>
      )}

      {isMember && <Button title="Leave group" variant="ghost" onPress={leave} />}
    </ScrollView>
  );
}

function Stat({ value, label, big }: { value: string; label: string; big?: boolean }) {
  return (
    <View style={[styles.stat, big && { flex: 1.5, backgroundColor: colors.primary }]}>
      <Text style={[styles.statValue, big && { color: '#fff' }]}>{value}</Text>
      <Text style={[styles.statLabel, big && { color: '#ffffffcc' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  memberName: { fontSize: 15, fontWeight: '600', color: colors.text },
  small: { fontSize: 12, color: colors.muted },
});
