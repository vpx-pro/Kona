import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui';
import { usePhotoUrl } from '@/lib/photos';
import { colors, formatSize, radius, spacing } from '@/lib/theme';
import type { Spot } from '@/lib/types';

export const STATUS_LABEL = { reported: 'Needs cleaning', scheduled: 'Cleanup planned', cleaned: 'Cleaned' } as const;

export function SpotCard({ spot }: { spot: Spot }) {
  const cover = usePhotoUrl(spot.cover_photo_path);
  return (
    <Pressable onPress={() => router.push(`/spot/${spot.id}`)} style={styles.card}>
      {cover ? <Image source={cover} style={styles.cover} contentFit="cover" /> : <View style={[styles.cover, styles.noCover]}><Ionicons name="image" size={28} color={colors.muted} /></View>}
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.cardTitle} numberOfLines={1}>{spot.title}</Text>
        <Text style={styles.cardMeta} numberOfLines={1}>{spot.city} · {formatSize(spot.kind, spot.size_m)}</Text>
        <Badge label={STATUS_LABEL[spot.status]} color={colors.spot[spot.status]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  cover: { width: 72, height: 72, borderRadius: radius.md },
  noCover: { backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: 13, color: colors.muted },
});
