import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Polygon, Polyline } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AreaEditor, minPoints, squareAround, type Drawn } from '@/components/AreaEditor';
import { Button, Field, text } from '@/components/ui';
import { RISHIKESH, useArea } from '@/lib/area';
import { getFix } from '@/lib/location';
import { MAP_PROVIDER } from '@/lib/maps';
import { addSpotPhoto, pendingPhoto, pickPhoto } from '@/lib/photos';
import { describe } from '@/lib/places';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, radius, spacing, WASTE_LABEL } from '@/lib/theme';
import { toGeoJsonCoords, type LatLng, type WasteType } from '@/lib/types';

const MAX_PHOTOS = 5;
const WEAK_GPS_M = 60;

type Photo = { uri: string; fromCamera: boolean };

const middle = (points: LatLng[]): LatLng => ({
  latitude: points.reduce((a, p) => a + p.latitude, 0) / points.length,
  longitude: points.reduce((a, p) => a + p.longitude, 0) / points.length,
});

/** Photo first: the phone's position fills in the place, so spotting takes a few taps. */
export default function NewSpot() {
  const { camera, map } = useLocalSearchParams<{ camera?: string; map?: string }>();
  const { area } = useArea();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [drawn, setDrawn] = useState<Drawn>({ kind: 'perimeter', points: [] });
  const [editing, setEditing] = useState(map === '1');
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('');
  // Once someone types a name, a late answer from the phone must not replace it.
  const typed = useRef({ title: false, city: false });
  const [waste, setWaste] = useState<WasteType | null>(null);
  const [note, setNote] = useState('');
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const here = useRef<{ lat: number; lng: number } | null>(null);

  const nameIt = useCallback(async (p: LatLng) => {
    const found = await describe(p);
    if (found.landmark && !typed.current.title) setTitle(`Near ${found.landmark}`.slice(0, 80));
    if (!typed.current.city) setCity(found.city?.slice(0, 60) ?? '');
  }, []);

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      const fix = await getFix();
      here.current = { lat: fix.lat, lng: fix.lng };
      const p = { latitude: fix.lat, longitude: fix.lng };
      setAccuracy(fix.accuracy);
      setDrawn((cur) => (cur.points.length ? cur : { kind: 'perimeter', points: squareAround(p) }));
      await nameIt(p);
    } catch {
      // No permission or no signal: the form offers the map instead.
    } finally {
      setLocating(false);
    }
  }, [nameIt]);

  const keep = useCallback(
    (photo: Photo) => {
      setPhotos((cur) => [...cur, photo].slice(0, MAX_PHOTOS));
      if (!here.current) locate();
    },
    [locate],
  );

  const addPhoto = useCallback(
    async (source: 'camera' | 'library') => {
      try {
        const uri = await pickPhoto(source);
        if (uri) keep({ uri, fromCamera: source === 'camera' });
      } catch (e) {
        Alert.alert('Photo', errorMessage(e));
      }
    },
    [keep],
  );

  // Opening from the Spot button goes straight to the camera.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    (async () => {
      // Android can restart the app while the camera is open; pick that photo up instead of losing it.
      const saved = await pendingPhoto();
      if (saved) keep({ uri: saved, fromCamera: true });
      else if (camera === '1') await addPhoto('camera');
    })();
  }, [camera, addPhoto, keep]);

  const leave = useCallback(() => {
    if (busy) return;
    if (!photos.length) return router.back();
    Alert.alert('Leave without saving?', 'Your photo won’t be added to the map.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => router.back() },
    ]);
  }, [busy, photos.length]);

  const closeEditor = useCallback(() => {
    if (map === '1' && !drawn.points.length && !photos.length) router.back();
    else setEditing(false);
  }, [map, drawn.points.length, photos.length]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editing) closeEditor();
      else leave();
      return true;
    });
    return () => sub.remove();
  }, [editing, closeEditor, leave]);

  /** Warns when an existing spot is within ~100 m, so people join it instead of duplicating. */
  async function confirmNotDuplicate(): Promise<boolean> {
    const c = middle(drawn.points);
    const { data } = await supabase.rpc('spots_nearby', { p_lat: c.latitude, p_lng: c.longitude, p_radius_km: 0.1 });
    const near = (data as { id: string; title: string }[] | null)?.[0];
    if (!near) return true;
    return new Promise((resolve) =>
      Alert.alert(
        'Already spotted?',
        `“${near.title}” is right here. You can open it and organize a cleanup there instead.`,
        [
          { text: 'Open it', onPress: () => { resolve(false); router.replace(`/spot/${near.id}`); } },
          { text: 'Add mine anyway', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      ),
    );
  }

  async function submit() {
    setBusy(true);
    try {
      if (!(await confirmNotDuplicate())) return;
      setStatus('Saving spot…');
      const { data: id, error } = await supabase.rpc('create_spot', {
        p_title: title.trim(),
        p_description: note.trim(),
        p_city: city.trim(),
        p_kind: drawn.kind,
        p_coords: toGeoJsonCoords(drawn.points),
      });
      if (error) throw error;

      // The spot is saved now; nothing after this should lose it or tempt a duplicate.
      if (waste) await supabase.rpc('set_spot_waste_type', { p_spot_id: id, p_waste_type: waste });
      let failed = 0;
      for (let i = 0; i < photos.length; i++) {
        setStatus(`Uploading photo ${i + 1} of ${photos.length}…`);
        // A gallery photo may be from somewhere else, so it isn't stamped with this position.
        await addSpotPhoto(id, photos[i].uri, photos[i].fromCamera ? here.current : null).catch(() => failed++);
      }
      const c = middle(drawn.points);
      router.replace({
        pathname: '/spot/spotted',
        params: { id, title: title.trim(), city: city.trim(), lat: String(c.latitude), lng: String(c.longitude), failed: String(failed) },
      });
    } catch (e) {
      Alert.alert('Could not save spot', errorMessage(e));
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  const placed = drawn.points.length >= minPoints(drawn.kind);
  const named = title.trim().length >= 3 && city.trim().length >= 2;
  const fromGallery = photos.some((p) => !p.fromCamera);

  if (editing) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={closeEditor} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} color={colors.primary} />
          </Pressable>
          <Text style={text.h2}>Mark the place</Text>
        </View>
        <AreaEditor
          start={drawn}
          centre={placed ? middle(drawn.points) : (area ?? RISHIKESH)}
          onDone={(d) => {
            setDrawn(d);
            setAccuracy(null);
            setEditing(false);
            nameIt(middle(d.points));
          }}
        />
      </SafeAreaView>
    );
  }

  if (!photos.length) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={styles.bar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={leave} hitSlop={10}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.start}>
          <Ionicons name="camera-outline" size={64} color={colors.primary} />
          <Text style={[text.h1, { textAlign: 'center' }]}>Show what needs cleaning</Text>
          <Text style={[text.muted, { textAlign: 'center', fontSize: 16, lineHeight: 23 }]}>
            {placed ? 'The place is marked. Now add a photo of the mess.' : 'One clear photo is enough. Kona marks the place for you.'}
          </Text>
        </View>
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <Button title="Take a photo" icon="camera-outline" onPress={() => addPhoto('camera')} />
          <Button title="Choose from gallery" icon="images-outline" variant="secondary" onPress={() => addPhoto('library')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.card }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.lg }} keyboardShouldPersistTaps="handled">
        <View>
          <Image source={photos[0].uri} style={styles.hero} contentFit="cover" accessibilityLabel="Your photo" />
          <SafeAreaView edges={['top']} style={styles.heroTop}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={leave} style={styles.round}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </SafeAreaView>
          {photos.length < MAX_PHOTOS && (
            <Pressable accessibilityRole="button" onPress={() => addPhoto('camera')} style={styles.more}>
              <Ionicons name="camera-outline" size={18} color={colors.text} />
              <Text style={styles.moreText}>Add another</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.form}>
          {photos.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {photos.map((p, i) => (
                <View key={p.uri}>
                  <Image source={p.uri} style={styles.thumb} contentFit="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${i + 1}`}
                    hitSlop={8}
                    onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))}
                    style={styles.remove}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}

          {placed ? (
            <View style={styles.place}>
              <View style={styles.map} pointerEvents="none">
                <MapView
                  key={`${drawn.kind}-${drawn.points.length}-${drawn.points[0].latitude}`}
                  provider={MAP_PROVIDER}
                  liteMode
                  mapType="hybrid"
                  style={StyleSheet.absoluteFill}
                  toolbarEnabled={false}
                  initialRegion={{ ...middle(drawn.points), latitudeDelta: 0.002, longitudeDelta: 0.002 }}
                >
                  {drawn.kind === 'perimeter' ? (
                    <Polygon coordinates={drawn.points} strokeColor={colors.accent} fillColor={colors.accent + '44'} strokeWidth={2} />
                  ) : (
                    <Polyline coordinates={drawn.points} strokeColor={colors.accent} strokeWidth={4} />
                  )}
                </MapView>
              </View>
              <View style={{ flex: 1 }}>
                <TextInput
                  value={title}
                  onChangeText={(v) => { typed.current.title = true; setTitle(v); }}
                  placeholder="Name this spot"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Name of the spot"
                  maxLength={80}
                  style={styles.title}
                />
                <TextInput
                  value={city}
                  onChangeText={(v) => { typed.current.city = true; setCity(v); }}
                  placeholder="City"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="City"
                  maxLength={60}
                  style={styles.city}
                />
                <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.change}>
                  <Text style={styles.changeText}>Change place or area</Text>
                </Pressable>
              </View>
            </View>
          ) : locating ? (
            <View style={styles.finding}>
              <ActivityIndicator color={colors.primary} />
              <Text style={text.muted}>Finding where you are…</Text>
            </View>
          ) : (
            <View style={styles.finding}>
              <Text style={[text.body, { flex: 1 }]}>Kona couldn’t find where you are.</Text>
              <Button title="Mark on map" variant="secondary" onPress={() => setEditing(true)} />
            </View>
          )}

          {placed && (fromGallery || (accuracy ?? 0) > WEAK_GPS_M) && (
            <Text style={styles.warn}>
              {fromGallery ? 'Photo from your gallery? Check that the place above is where you took it.' : 'The GPS signal is weak here. Check that the place above is right.'}
            </Text>
          )}

          <View style={{ gap: spacing.md }}>
            <Text style={text.h3}>What is it mostly?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {(Object.keys(WASTE_LABEL) as WasteType[]).map((k) => {
                const on = waste === k;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setWaste(on ? null : k)}
                    style={[styles.kind, on && styles.kindOn]}
                  >
                    <Text style={[styles.kindText, on && { color: '#fff' }]}>{WASTE_LABEL[k]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Field label="Anything to add? (optional)" value={note} onChangeText={setNote} placeholder="Bottles along the steps" maxLength={1000} />
        </View>
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={styles.foot}>
        {status ? <Text style={[text.muted, { textAlign: 'center' }]}>{status}</Text> : null}
        <Button title="Put it on the map" onPress={submit} loading={busy} disabled={!placed || !named} style={{ minHeight: 56 }} />
        {placed && !named && !locating ? <Text style={[text.muted, { textAlign: 'center' }]}>Add a name and city to continue.</Text> : null}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg, minHeight: 52 },
  start: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xxl },
  hero: { width: '100%', height: 320, backgroundColor: colors.border },
  heroTop: { position: 'absolute', top: 0, left: 0, padding: spacing.lg },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  more: { position: 'absolute', right: spacing.lg, bottom: 40, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.card, elevation: 3 },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.text },
  form: { marginTop: -24, backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg, paddingTop: 22, gap: spacing.xl },
  thumb: { width: 72, height: 72, borderRadius: radius.md },
  remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: '#0F172Acc', alignItems: 'center', justifyContent: 'center' },
  place: { flexDirection: 'row', gap: spacing.md },
  map: { width: 92, height: 104, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.border },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, paddingVertical: 2, paddingHorizontal: 0 },
  city: { fontSize: 15, color: colors.muted, paddingVertical: 2, paddingHorizontal: 0 },
  change: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  changeText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  finding: { minHeight: 104, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  warn: { backgroundColor: '#FEF3C7', color: '#4A3A12', fontSize: 14, lineHeight: 20, borderRadius: radius.md, padding: spacing.md, overflow: 'hidden' },
  kind: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: 22, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: colors.card },
  kindOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  kindText: { fontSize: 15, fontWeight: '700', color: colors.text },
  foot: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
});
