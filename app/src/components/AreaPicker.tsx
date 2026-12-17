import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, text } from '@/components/ui';
import { cityArea, RISHIKESH, useArea } from '@/lib/area';
import { suggestCities } from '@/lib/cities';
import { MAP_PROVIDER } from '@/lib/maps';
import { errorMessage } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** "Ram Jhula, Rishikesh ⌄" — shows the current area and opens the picker. */
export function AreaPill({ floating }: { floating?: boolean }) {
  const { area } = useArea();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Area: ${area?.label ?? 'not chosen'}. Change area`}
        onPress={() => setOpen(true)}
        style={[styles.pill, floating && styles.floating]}
      >
        <Ionicons name="location-outline" size={20} color={colors.primary} />
        <Text style={styles.pillText} numberOfLines={1}>{area?.label ?? 'Choose your area'}</Text>
        <Ionicons name="chevron-down" size={16} color={colors.muted} />
      </Pressable>
      <AreaSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function AreaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { recent, pick, search, useMyLocation: locate } = useArea();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<'search' | 'locate' | null>(null);

  function close() {
    setQuery('');
    onClose();
  }

  async function run(kind: 'search' | 'locate') {
    if (kind === 'search' && !query.trim()) return;
    setBusy(kind);
    try {
      if (kind === 'search') {
        if (await search(query)) close();
        else Alert.alert('Not found', 'Try the nearest big city, like "Pune". With location allowed, you can search for any area.');
      } else if (await locate()) close();
      else askForSettings();
    } catch (e) {
      Alert.alert(kind === 'search' ? 'Search' : 'Location', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const matches = suggestCities(query).map(cityArea);
  const places = matches.length ? matches : recent.length ? recent : [RISHIKESH];
  const tag = (i: number) => (matches.length ? 'City' : !recent.length ? 'Has spots' : i === 0 ? 'Now' : 'Recent');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Text style={text.h2}>Where are you cleaning?</Text>
          <View style={styles.search}>
            <Ionicons name="search" size={20} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => run('search')}
              placeholder="Search an area or city"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Search an area or city"
              returnKeyType="search"
              autoCorrect={false}
              style={styles.input}
            />
            {busy === 'search' && <ActivityIndicator color={colors.primary} />}
          </View>
          <Button title="Use where I am now" icon="locate" variant="secondary" loading={busy === 'locate'} onPress={() => run('locate')} />
          <View style={{ minHeight: 54 }}>
            {places.map((a, i) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                onPress={() => {
                  pick(a);
                  close();
                }}
                style={styles.place}
              >
                <Text style={styles.placeName} numberOfLines={1}>{a.label}</Text>
                <Text style={text.muted}>{tag(i)}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={text.muted}>Kona remembers your choice until you change it.</Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function askForSettings() {
  Alert.alert('Location is off for Kona', 'You can search for your area instead, or allow location in Settings.', [
    { text: 'Search instead', style: 'cancel' },
    { text: 'Open Settings', onPress: () => Linking.openSettings() },
  ]);
}

/** Shown once, before Kona knows where to look. The system pop-up only follows a tap. */
export function ChooseAreaScreen() {
  const { useMyLocation: locate } = useArea();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  async function allow() {
    setBusy(true);
    // "No" is a fine answer: carry on by letting them choose.
    const ok = await locate().catch(() => false);
    setBusy(false);
    if (!ok) setOpen(true);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={{ flex: 1 }} pointerEvents="none">
        <MapView
          provider={MAP_PROVIDER}
          style={StyleSheet.absoluteFill}
          initialRegion={{ latitude: RISHIKESH.latitude, longitude: RISHIKESH.longitude, latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        />
      </View>
      <View style={[styles.intro, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={styles.headline}>See what needs cleaning around you</Text>
        <Text style={styles.lead}>Kona uses your location to show nearby corners and to check you in at a cleanup.</Text>
        <View style={styles.tip}>
          <Text style={text.body}>
            Pick <Text style={{ fontWeight: '700' }}>While using the app</Text> on the next screen and your phone won’t keep asking.
          </Text>
        </View>
        <Button title="Use my location" icon="locate" loading={busy} onPress={allow} />
        <Button title="Choose my area instead" variant="ghost" onPress={() => setOpen(true)} />
      </View>
      <AreaSheet visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, flexShrink: 1 },
  floating: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.border, elevation: 3 },
  pillText: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: '#0F172A80' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg, paddingTop: spacing.xl, gap: spacing.md },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: '#F1F5F9', borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 52 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: 0 },
  place: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 54, borderBottomWidth: 1, borderBottomColor: colors.border },
  placeName: { fontSize: 16, color: colors.text, flexShrink: 1 },
  intro: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -28, padding: spacing.xl, gap: spacing.md },
  headline: { fontSize: 30, lineHeight: 35, fontWeight: '900', color: colors.text, letterSpacing: -0.5 },
  lead: { fontSize: 16, lineHeight: 24, color: '#334155' },
  tip: { backgroundColor: '#F1F5F9', borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm },
});
