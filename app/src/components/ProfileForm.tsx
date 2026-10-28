import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Field } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, spacing } from '@/lib/theme';

const AVAILABILITY = ['Weekday mornings', 'Weekday evenings', 'Saturdays', 'Sundays'];
// Launch cities first.
const CITIES = ['Rishikesh', 'Haridwar', 'Dehradun', 'Mumbai', 'Delhi', 'Bengaluru', 'Pune'];

export function ProfileForm({ submitLabel, onDone }: { submitLabel: string; onDone?: () => void }) {
  const { session, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [availability, setAvailability] = useState<string[]>(profile?.availability ?? []);
  const [busy, setBusy] = useState(false);

  const toggle = (a: string) =>
    setAvailability((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]));

  async function save() {
    if (!session) return;
    setBusy(true);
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
      <Button title={submitLabel} onPress={save} loading={busy} disabled={name.trim().length < 2 || city.trim().length < 2} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
});
