import RNDateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip, Field, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useGroup } from '@/lib/groups';
import { remindMe } from '@/lib/reminders';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

const DURATIONS = [1, 2, 3, 4];
const SIZES = [10, 20, 30, 50];

function nextSaturdayMorning() {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  d.setHours(7, 0, 0, 0);
  return d;
}

export default function NewEvent() {
  const { spotId, spotTitle } = useLocalSearchParams<{ spotId: string; spotTitle?: string }>();
  const [title, setTitle] = useState(spotTitle ? `Cleanup: ${spotTitle}`.slice(0, 80) : '');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState(nextSaturdayMorning);
  const [hours, setHours] = useState(2);
  const [meetingPoint, setMeetingPoint] = useState('');
  const [max, setMax] = useState('20');
  const [busy, setBusy] = useState(false);
  const { profile } = useAuth();
  const group = useGroup(profile?.group_id);
  const [underGroup, setUnderGroup] = useState(true);

  function pick(mode: 'date' | 'time') {
    const apply = (d: Date) =>
      setStartsAt((cur) => {
        const next = new Date(cur);
        if (mode === 'date') next.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
        else next.setHours(d.getHours(), d.getMinutes(), 0, 0);
        return next;
      });
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: startsAt, mode, minimumDate: new Date(), onValueChange: (_e, d) => apply(d) });
    }
  }

  async function create() {
    const maxVolunteers = parseInt(max, 10);
    if (!(maxVolunteers >= 1 && maxVolunteers <= 500)) return Alert.alert('Volunteers', 'Enter a number between 1 and 500.');
    if (startsAt.getTime() < Date.now()) return Alert.alert('Start time', 'Pick a time in the future.');
    setBusy(true);
    const endsAt = new Date(startsAt.getTime() + hours * 3600 * 1000);
    const { data, error } = await supabase.rpc('create_event', {
      p_spot_id: spotId,
      p_title: title.trim(),
      p_description: description.trim(),
      p_starts_at: startsAt.toISOString(),
      p_ends_at: endsAt.toISOString(),
      p_meeting_point: meetingPoint.trim(),
      p_max_volunteers: maxVolunteers,
      p_group_id: group && underGroup ? group.id : null,
    });
    setBusy(false);
    if (error) return Alert.alert('Could not create cleanup', errorMessage(error));
    remindMe({
      id: data as string,
      title: title.trim(),
      starts_at: startsAt.toISOString(),
      meeting_point: meetingPoint.trim() || null,
      spot_title: spotTitle ?? 'the spot',
      status: 'scheduled',
    });
    router.replace(`/event/${data}`);
  }

  const dateLabel = startsAt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const timeLabel = startsAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl }} keyboardShouldPersistTaps="handled">
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} />

      <View style={{ gap: spacing.sm }}>
        <Text style={text.h3}>When</Text>
        {Platform.OS === 'android' ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable style={[styles.picker, { flex: 1.6 }]} onPress={() => pick('date')}>
              <Text style={styles.pickerLabel}>Date</Text>
              <Text style={styles.pickerValue}>{dateLabel}</Text>
            </Pressable>
            <Pressable style={[styles.picker, { flex: 1 }]} onPress={() => pick('time')}>
              <Text style={styles.pickerLabel}>Start</Text>
              <Text style={styles.pickerValue}>{timeLabel}</Text>
            </Pressable>
          </View>
        ) : (
          <RNDateTimePicker value={startsAt} mode="datetime" minimumDate={new Date()} onValueChange={(_e, d) => setStartsAt(d)} />
        )}
        <Text style={styles.sub}>Duration</Text>
        <View style={styles.chips}>
          {DURATIONS.map((h) => (
            <Chip key={h} label={`${h} hour${h > 1 ? 's' : ''}`} active={hours === h} onPress={() => setHours(h)} />
          ))}
        </View>
      </View>

      <Field
        label="Meeting point"
        value={meetingPoint}
        onChangeText={setMeetingPoint}
        placeholder="e.g. Near the Koliwada jetty steps"
        maxLength={200}
      />

      <View style={{ gap: spacing.sm }}>
        <Field label="Max volunteers" value={max} onChangeText={(v) => setMax(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} />
        <View style={styles.chips}>
          {SIZES.map((n) => (
            <Chip key={n} label={String(n)} active={max === String(n)} onPress={() => setMax(String(n))} />
          ))}
        </View>
      </View>

      {group && (
        <View style={{ gap: spacing.sm }}>
          <Text style={text.h3}>Organize as</Text>
          <View style={styles.chips}>
            <Chip label={group.name} active={underGroup} onPress={() => setUnderGroup(true)} />
            <Chip label="Just me" active={!underGroup} onPress={() => setUnderGroup(false)} />
          </View>
          <Text style={styles.sub2}>{underGroup ? `Shows "With ${group.name}" on the cleanup and counts toward the group's impact.` : 'Listed under your name only.'}</Text>
        </View>
      )}

      <Field
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="What to bring: gloves, sacks, water. Wear closed shoes."
        multiline
        maxLength={1000}
      />

      <View style={styles.note}>
        <Text style={styles.noteText}>
          As organizer you’ll take the before photo when the cleanup starts and the after photo when it ends — from inside the area. Volunteers’ hours count once both photos are in.
        </Text>
      </View>

      <Button title="Create cleanup" icon="megaphone" onPress={create} loading={busy} disabled={title.trim().length < 3} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  picker: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.card, gap: 2 },
  pickerLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  pickerValue: { fontSize: 16, color: colors.text, fontWeight: '600' },
  sub: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: spacing.sm },
  sub2: { fontSize: 12, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md },
  noteText: { color: colors.primaryDark, fontSize: 13, lineHeight: 19 },
});
