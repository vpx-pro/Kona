import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Row } from '@/components/ui';
import { colors, formatWhen, radius, spacing } from '@/lib/theme';
import type { EventStatus, KonaEvent } from '@/lib/types';

export const EVENT_STATUS: Record<EventStatus, { label: string; color: string }> = {
  scheduled: { label: 'Upcoming', color: colors.primary },
  live: { label: 'Happening now', color: colors.accent },
  completed: { label: 'Completed', color: colors.success },
  cancelled: { label: 'Cancelled', color: colors.muted },
};

export function EventCard({ event, showSpot }: { event: KonaEvent; showSpot?: boolean }) {
  const st = EVENT_STATUS[event.status];
  const spotsLeft = event.max_volunteers - event.joined_count;
  return (
    <Pressable onPress={() => router.push(`/event/${event.id}`)} style={styles.card}>
      <View style={styles.head}>
        <Badge label={st.label} color={st.color} />
        {event.status === 'scheduled' && (
          <Text style={styles.count}>{spotsLeft > 0 ? `${spotsLeft} spots left` : 'Full'}</Text>
        )}
      </View>
      <Text style={styles.title}>{event.title}</Text>
      {showSpot && <Row icon="location-outline" text={`${event.spot_title} · ${event.city}`} />}
      {event.group_name && <Row icon="people-circle-outline" text={`With ${event.group_name}`} />}
      <Row icon="time-outline" text={formatWhen(event.starts_at, event.ends_at)} />
      <Row icon="people-outline" text={`${event.joined_count}/${event.max_volunteers} volunteers · by ${event.organizer_name ?? 'organizer'}`} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, gap: 6, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
});
