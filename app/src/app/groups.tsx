import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Empty, Field, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { normalizeCode } from '@/lib/groups';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';
import type { Group, GroupRow } from '@/lib/types';

/** Every volunteer group, grouped by city. Superadmins create new ones here. */
export default function Groups() {
  const { isAdmin } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('groups_view').select('*').order('city').order('name');
    setGroups((data as Group[] | null) ?? []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const byCity = new Map<string, Group[]>();
  for (const g of groups) byCity.set(g.city, [...(byCity.get(g.city) ?? []), g]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Text style={text.muted}>
        NGOs, trusts and clubs that clean up together. Members keep their own profile and hours; the group shows its combined impact.
      </Text>

      {isAdmin &&
        (creating ? (
          <NewGroupForm
            onDone={(g) => {
              setCreating(false);
              load();
              Alert.alert('Group created', `Share the join code ${g.join_code} with ${g.name}. Volunteers enter it on their profile.`);
            }}
            onCancel={() => setCreating(false)}
          />
        ) : (
          <Button title="New group" icon="add" onPress={() => setCreating(true)} />
        ))}

      {groups.length === 0 && <Empty icon="people-outline" title="No groups yet" body={isAdmin ? 'Create the first one above.' : 'Ask Kona to add your trust or club.'} />}

      {[...byCity.entries()].map(([city, list]) => (
        <View key={city} style={{ gap: spacing.sm }}>
          <Text style={text.h2}>{city}</Text>
          {list.map((g) => (
            <Pressable key={g.id} onPress={() => router.push(`/group/${g.id}`)} style={styles.row}>
              <Ionicons name="people-circle" size={32} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{g.name}</Text>
                <Text style={styles.small}>
                  {g.member_count} {g.member_count === 1 ? 'member' : 'members'}
                  {isAdmin ? ` · code ${g.join_code}` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

function NewGroupForm({ onDone, onCancel }: { onDone: (g: GroupRow) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    const { data, error } = await supabase.rpc('admin_create_group', {
      p_name: name.trim(),
      p_city: city.trim(),
      p_code: code,
      p_description: description.trim() || null,
    });
    setBusy(false);
    if (error) return Alert.alert('Could not create group', errorMessage(error));
    onDone(data as GroupRow);
  }

  return (
    <Card>
      <Text style={text.h3}>New group</Text>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Shiv Ganga Trust" maxLength={80} />
      <Field label="City" value={city} onChangeText={setCity} placeholder="e.g. Rishikesh" maxLength={60} />
      <Field
        label="Join code"
        value={code}
        onChangeText={(v) => setCode(normalizeCode(v))}
        placeholder="e.g. SHIVGANGA"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        hint="4–12 letters or digits. Volunteers type this to join."
      />
      <Field label="About (optional)" value={description} onChangeText={setDescription} placeholder="What the group does and where" multiline maxLength={300} />
      <Button title="Create group" onPress={create} loading={busy} disabled={name.trim().length < 3 || city.trim().length < 2 || code.length < 4} />
      <Button title="Cancel" variant="ghost" onPress={onCancel} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  small: { fontSize: 12, color: colors.muted },
});
