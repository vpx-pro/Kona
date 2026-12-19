import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';

import { Button, Card, Empty, text } from '@/components/ui';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, spacing } from '@/lib/theme';

type Blocked = { user_id: string; full_name: string | null; blocked_at: string };

export default function BlockedUsers() {
  const [people, setPeople] = useState<Blocked[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_blocked_users');
    if (error) Alert.alert('Could not load', errorMessage(error));
    setPeople((data as Blocked[]) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function unblock(p: Blocked) {
    setBusy(p.user_id);
    const { error } = await supabase.rpc('unblock_user', { p_user_id: p.user_id });
    setBusy(null);
    if (error) return Alert.alert('Could not unblock', errorMessage(error));
    setPeople((list) => (list ?? []).filter((x) => x.user_id !== p.user_id));
  }

  if (!people) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
      <Text style={text.muted}>
        You don’t see spots or cleanups from people you block. To block someone, open one of their spots or cleanups and tap the flag.
      </Text>
      {people.length === 0 ? (
        <Empty icon="shield-checkmark-outline" title="No one blocked" />
      ) : (
        people.map((p) => (
          <Card key={p.user_id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Text style={text.h3}>{p.full_name ?? 'Kona member'}</Text>
                <Text style={text.muted}>Blocked on {new Date(p.blocked_at).toLocaleDateString('en-IN')}</Text>
              </View>
              <Button title="Unblock" variant="secondary" loading={busy === p.user_id} onPress={() => unblock(p)} />
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}
