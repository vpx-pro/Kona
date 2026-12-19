import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SpotCard } from '@/components/SpotCard';
import { Button, Card, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useGroup } from '@/lib/groups';
import { deleteMyPhotos } from '@/lib/photos';
import { errorMessage, supabase } from '@/lib/supabase';
import { CHAI_COINS, COINS_PER_HOUR, colors, formatHours, PRIVACY_URL, spacing } from '@/lib/theme';
import type { Spot, VolunteerHours } from '@/lib/types';


export default function Me() {
  const { session, profile, isAdmin } = useAuth();
  const [hours, setHours] = useState<VolunteerHours | null>(null);
  const [spots, setSpots] = useState<Spot[]>([]);
  const group = useGroup(profile?.group_id);

  useFocusEffect(
    useCallback(() => {
      const uid = session?.user.id;
      if (!uid) return;
      supabase.from('volunteer_hours').select('*').eq('user_id', uid).maybeSingle().then(({ data }) => setHours(data as VolunteerHours | null));
      supabase.from('spots_view').select('*').eq('created_by', uid).order('created_at', { ascending: false }).then(({ data }) => setSpots((data as Spot[]) ?? []));
    }, [session?.user.id]),
  );

  function deleteAccount() {
    Alert.alert(
      'Delete your account?',
      'This permanently removes your profile, spots, cleanups you organized, photos and hours. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: async () => {
            try {
              if (session) await deleteMyPhotos(session.user.id);
              const { error } = await supabase.rpc('delete_my_account');
              if (error) throw error;
              await supabase.auth.signOut();
            } catch (e) {
              Alert.alert('Could not delete account', errorMessage(e));
            }
          },
        },
      ],
    );
  }

  const coins = hours?.coins ?? 0;
  const chais = Math.floor(coins / CHAI_COINS);
  const toNext = CHAI_COINS - (coins % CHAI_COINS);

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }}>
      <View style={{ gap: 4 }}>
        <Text style={text.h1}>{profile?.full_name ?? 'You'}</Text>
        <Text style={text.muted}>
          {profile?.city} · {session?.user.email}
        </Text>
      </View>

      {group ? (
        <Pressable onPress={() => router.push(`/group/${group.id}`)} style={styles.groupRow}>
          <Ionicons name="people-circle" size={32} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.groupName}>{group.name}</Text>
            <Text style={styles.statLabel}>
              {group.city} · {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
              {profile?.group_lead ? ' · you lead' : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      ) : (
        <Pressable onPress={() => router.push('/profile/edit')} style={styles.groupRow}>
          <Ionicons name="people-circle-outline" size={32} color={colors.muted} />
          <Text style={[text.muted, { flex: 1 }]}>Part of a volunteer group or trust? Enter its code.</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      )}

      <View style={styles.stats}>
        <Stat value={formatHours(hours?.verified_minutes ?? 0)} label="Verified hours" big />
        <Stat value={String(hours?.cleanups ?? 0)} label="Cleanups" />
        <Stat value={`${Math.round(Number(hours?.team_kg ?? 0))} kg`} label="Collected" />
      </View>
      {(hours?.pending_minutes ?? 0) > 0 && (
        <Text style={text.muted}>+ {formatHours(hours!.pending_minutes)} waiting for the organizer’s after photo.</Text>
      )}

      <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
        <Text style={[text.h3, { color: colors.primaryDark }]}>
          🪙 {coins} SocialCoin{coins === 1 ? '' : 's'}
          {chais > 0 ? ` · ${chais} chai${chais === 1 ? '' : 's'} earned` : ''}
        </Text>
        <View style={styles.coinTrack}>
          <View style={[styles.coinFill, { width: `${Math.round((toNext === CHAI_COINS ? 0 : (CHAI_COINS - toNext) / CHAI_COINS) * 100)}%` }]} />
        </View>
        <Text style={{ color: colors.primaryDark }}>
          {toNext} more coin{toNext === 1 ? '' : 's'} to your next chai. You earn {COINS_PER_HOUR} coins for every verified hour; {CHAI_COINS} coins is one chai. Redeeming at partner cafés is coming.
        </Text>
      </Card>

      <View style={{ gap: spacing.md }}>
        <Text style={text.h2}>Spots you reported</Text>
        {spots.length === 0 ? <Text style={text.muted}>None yet — tap Spot to report an area.</Text> : spots.map((s) => <SpotCard key={s.id} spot={s} />)}
      </View>

      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        {isAdmin && <Button title="Admin: all spots & cleanups" icon="globe-outline" onPress={() => router.push('/admin')} />}
        <Button title="Edit profile" icon="create-outline" variant="secondary" onPress={() => router.push('/profile/edit')} />
        <Button title="Volunteer groups" icon="people-outline" variant="secondary" onPress={() => router.push('/groups')} />
        <Button title="Blocked users" icon="ban-outline" variant="secondary" onPress={() => router.push('/blocked')} />
        <Button title="Privacy policy" icon="shield-checkmark-outline" variant="secondary" onPress={() => Linking.openURL(PRIVACY_URL)} />
        <Button title="Sign out" icon="log-out-outline" variant="secondary" onPress={() => supabase.auth.signOut()} />
        <Button title="Delete account" variant="ghost" onPress={deleteAccount} />
      </View>
    </ScrollView>
  );
}

function Stat({ value, label, big }: { value: string; label: string; big?: boolean }) {
  return (
    <View style={[styles.stat, big && { flex: 1.6, backgroundColor: colors.primary }]}>
      <Text style={[styles.statValue, big && { color: '#fff' }]}>{value}</Text>
      <Text style={[styles.statLabel, big && { color: '#ffffffcc' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 16, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  coinTrack: { height: 8, borderRadius: 4, backgroundColor: '#ffffffaa', overflow: 'hidden' },
  coinFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  groupName: { fontSize: 15, fontWeight: '700', color: colors.text },
});
