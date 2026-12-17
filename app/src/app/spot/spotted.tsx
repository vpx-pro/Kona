import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spotsNear } from '@/lib/nearby';
import { spotMessage } from '@/lib/share';
import { colors, radius, spacing } from '@/lib/theme';

const home = () => router.dismissTo('/');

/** After a spot is saved: what happens next, and the two ways to make it happen. */
export default function Spotted() {
  const { id, title, city, lat, lng, failed } = useLocalSearchParams<{ id: string; title: string; city: string; lat: string; lng: string; failed?: string }>();
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    spotsNear({ latitude: Number(lat), longitude: Number(lng) })
      .then((spots) => setOpen(spots.filter((s) => s.status !== 'cleaned').length))
      .catch(() => {});
  }, [lat, lng]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      home();
      return true;
    });
    return () => sub.remove();
  }, []);

  const missing = Number(failed ?? 0);

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="light" />
      <View style={{ alignItems: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={home} hitSlop={10} style={{ padding: spacing.xs }}>
          <Ionicons name="close" size={28} color="#fff" />
        </Pressable>
      </View>
      <Text style={styles.headline}>Spotted. Now it can be cleaned.</Text>
      {!!open && (
        <Text style={styles.lead}>
          {open === 1 ? `It’s the first open hotspot around ${city}.` : `That makes ${open} open hotspots around ${city}.`}
        </Text>
      )}
      {missing > 0 && (
        <Pressable accessibilityRole="button" onPress={() => router.replace(`/spot/${id}`)} style={styles.missing}>
          <Text style={{ fontSize: 15, lineHeight: 21, color: '#1F1300' }}>
            {missing === 1 ? 'A photo' : `${missing} photos`} didn’t upload. The spot is saved: tap here to add {missing === 1 ? 'it' : 'them'} again.
          </Text>
        </Pressable>
      )}
      <View style={{ marginTop: spacing.lg }}>
        <Step done title="You spotted it" body={`${title}, today`} />
        <Step n={2} title="Someone plans a cleanup" body="Any group or volunteer can" />
        <Step n={3} title="Cleaned, with proof" body="You see the before and after" last />
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ gap: spacing.sm }}>
        <Action
          label="Share it with a group"
          bg={colors.amber}
          fg="#1F1300"
          onPress={() => Share.share({ message: spotMessage({ title, city, lat: Number(lat), lng: Number(lng) }) })}
        />
        <Action label="Plan a cleanup here" bg="#fff" fg={colors.primaryDark} onPress={() => router.replace({ pathname: '/event/new', params: { spotId: id, spotTitle: title } })} />
        <Action label="Spot another" fg="#fff" onPress={() => router.replace({ pathname: '/spot/new', params: { camera: '1' } })} />
      </View>
    </SafeAreaView>
  );
}

function Step({ n, done, title, body, last }: { n?: number; done?: boolean; title: string; body: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ alignItems: 'center' }}>
        <View style={[styles.dot, done && { backgroundColor: colors.amber, borderColor: colors.amber }]}>
          {done ? <Ionicons name="checkmark" size={20} color="#1F1300" /> : <Text style={{ color: '#fff', fontWeight: '800' }}>{n}</Text>}
        </View>
        {!last && <View style={styles.line} />}
      </View>
      <View style={{ flex: 1, paddingTop: 4 }}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: '#fff' }}>{title}</Text>
        <Text style={{ fontSize: 14, color: '#D5F5EF' }} numberOfLines={1}>{body}</Text>
      </View>
    </View>
  );
}

function Action({ label, bg, fg, onPress }: { label: string; bg?: string; fg: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, bg ? { backgroundColor: bg } : null, pressed && { opacity: 0.85 }]}>
      <Text style={{ fontSize: 16, fontWeight: '700', color: fg }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.primary, padding: 22, gap: spacing.md },
  headline: { fontSize: 37, lineHeight: 42, fontWeight: '900', color: '#fff', letterSpacing: -0.8 },
  lead: { fontSize: 17, lineHeight: 25, color: '#E6FFFA' },
  missing: { backgroundColor: '#FEF3C7', borderRadius: radius.md, padding: spacing.md },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: '#7FC9BF', alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, height: 26, backgroundColor: '#7FC9BF' },
  action: { minHeight: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
