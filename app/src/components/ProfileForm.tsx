import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Field } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { joinGroup, leaveGroup, normalizeCode, takePendingCode, useGroup } from '@/lib/groups';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

const AVAILABILITY = ['Weekday mornings', 'Weekday evenings', 'Saturdays', 'Sundays'];
// Launch cities first.
const CITIES = ['Rishikesh', 'Haridwar', 'Dehradun', 'Mumbai', 'Delhi', 'Bengaluru', 'Pune'];

export function ProfileForm({ submitLabel, onDone }: { submitLabel: string; onDone?: () => void }) {
  const { session, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [availability, setAvailability] = useState<string[]>(profile?.availability ?? []);
  const [groupCode, setGroupCode] = useState('');
  const [busy, setBusy] = useState(false);
  const group = useGroup(profile?.group_id);

  // An invite link opened before onboarding pre-fills the code.
  useEffect(() => {
    takePendingCode().then((code) => {
      if (code && !profile?.group_id) setGroupCode(code);
    });
  }, [profile?.group_id]);

  const toggle = (a: string) =>
    setAvailability((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]));

  async function save() {
    if (!session) return;
    setBusy(true);
    // Join first: a wrong code should be fixable before the profile is marked onboarded.
    if (groupCode && !profile?.group_id) {
      try {
        await joinGroup(groupCode);
      } catch (e) {
        setBusy(false);
        return Alert.alert('Group code', errorMessage(e));
      }
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: name.trim(),
        city: city.trim(),
        phone: phone.trim() || null,
        availability,
        onboarded: true,
      })
      .eq('id', session.user.id);
    if (error) {
      setBusy(false);
      return Alert.alert('Could not save', errorMessage(error));
    }
    await refreshProfile();
    setBusy(false);
    onDone?.();
  }

  const leave = () =>
    Alert.alert(`Leave ${group?.name}?`, 'Your own hours and cleanups stay on your profile.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveGroup();
            await refreshProfile();
          } catch (e) {
            Alert.alert('Could not leave', errorMessage(e));
          }
        },
      },
    ]);

  return (
    <View style={{ gap: spacing.lg }}>
      <Field label="Your name" value={name} onChangeText={setName} placeholder="Full name" autoComplete="name" maxLength={80} />
      <View style={{ gap: spacing.sm }}>
        <Field label="City" value={city} onChangeText={setCity} placeholder="Where do you live?" maxLength={60} />
        <View style={styles.wrap}>
          {CITIES.map((c) => (
            <Chip key={c} label={c} active={city === c} onPress={() => setCity(c)} />
          ))}
        </View>
      </View>
      <Field
        label="Phone (optional)"
        value={phone}
        onChangeText={setPhone}
        placeholder="+91 98xxxxxxx"
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={20}
        hint="Only organizers of cleanups you join can see this."
      />
      <View style={{ gap: spacing.sm }}>
        <Text style={styles.label}>When are you usually free?</Text>
        <View style={styles.wrap}>
          {AVAILABILITY.map((a) => (
            <Chip key={a} label={a} active={availability.includes(a)} onPress={() => toggle(a)} />
          ))}
        </View>
      </View>

      {profile?.group_id && group ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={styles.label}>Your group</Text>
          <View style={styles.groupRow}>
            <Ionicons name="people-circle" size={32} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.groupName}>{group.name}</Text>
              <Text style={styles.hint}>
                {group.city}
                {profile.group_lead ? ' · you are a group lead' : ''}
              </Text>
            </View>
            <Pressable onPress={leave} hitSlop={8}>
              <Text style={styles.leave}>Leave</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Field
          label="Group code (optional)"
          value={groupCode}
          onChangeText={(v) => setGroupCode(normalizeCode(v))}
          placeholder="e.g. SHIVGANGA"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
          hint="Part of a volunteer group or trust? Enter the code your group lead shared. You can skip this."
        />
      )}

      <Button title={submitLabel} onPress={save} loading={busy} disabled={name.trim().length < 2 || city.trim().length < 2} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  hint: { fontSize: 12, color: colors.muted },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  groupName: { fontSize: 15, fontWeight: '600', color: colors.text },
  leave: { color: colors.danger, fontWeight: '600' },
});
