import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';

import { Button, Card, Empty, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { joinGroup, normalizeCode, takePendingCode } from '@/lib/groups';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, spacing } from '@/lib/theme';
import type { Group } from '@/lib/types';

/** Opened from an invite link (kona://join/CODE). Shows the group and asks before joining. */
export default function JoinGroup() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = normalizeCode(raw ?? '');
  const { profile, refreshProfile } = useAuth();
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    takePendingCode(); // the link reached the app, so the stored copy is no longer needed
    supabase
      .from('groups_view')
      .select('*')
      .eq('join_code', code)
      .maybeSingle()
      .then(({ data }) => setGroup((data as Group | null) ?? null));
  }, [code]);

  async function join() {
    setBusy(true);
    try {
      const g = await joinGroup(code);
      await refreshProfile();
      router.replace(`/group/${g.id}`);
    } catch (e) {
      setBusy(false);
      Alert.alert('Could not join', errorMessage(e));
    }
  }

  if (group === undefined) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;
  if (group === null) {
    return (
      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <Empty icon="people-outline" title="No group has this code" body={`"${code}" doesn’t match any group. Check it with your group lead.`} />
        <Button title="Back" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  const already = profile?.group_id === group.id;
  const switching = !!profile?.group_id && !already;

  return (
    <View style={{ padding: spacing.lg, gap: spacing.lg }}>
      <Card>
        <Text style={text.h2}>{group.name}</Text>
        <Text style={text.muted}>
          {group.city} · {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
        </Text>
        {group.description && <Text style={text.body}>{group.description}</Text>}
      </Card>
      {already ? (
        <>
          <Text style={text.muted}>You’re already part of this group.</Text>
          <Button title="Open group" icon="people-circle-outline" onPress={() => router.replace(`/group/${group.id}`)} />
        </>
      ) : (
        <>
          {switching && <Text style={text.muted}>You can be in one group at a time. Joining moves you out of your current group.</Text>}
          <Button title={switching ? 'Switch to this group' : 'Join this group'} icon="people-circle-outline" onPress={join} loading={busy} />
          <Button title="Not now" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </>
      )}
    </View>
  );
}
