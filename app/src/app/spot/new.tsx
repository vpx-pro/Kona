import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from 'react-native-maps';

import { Button, Field, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ensureLocationPermission, getFix, getRoughPosition } from '@/lib/location';
import { addSpotPhoto, pickPhoto } from '@/lib/photos';
import { cityAt, resolvePlace } from '@/lib/places';
import { errorMessage, supabase } from '@/lib/supabase';
import { MAP_PROVIDER } from '@/lib/maps';
import { colors, MUMBAI, radius, spacing } from '@/lib/theme';
import { toGeoJsonCoords, type LatLng, type SpotKind } from '@/lib/types';

const MAX_PHOTOS = 5;
const AROUND_ME_HALF_SIDE_M = 25; // "Area around me" draws a ~50 m × 50 m square

/** Square of corners around a point, `half` metres from the centre on each side. */
function squareAround(c: LatLng, half: number): LatLng[] {
  const dLat = half / 111_320;
  const dLng = half / (111_320 * Math.cos((c.latitude * Math.PI) / 180));
  return [
    { latitude: c.latitude + dLat, longitude: c.longitude - dLng },
    { latitude: c.latitude + dLat, longitude: c.longitude + dLng },
    { latitude: c.latitude - dLat, longitude: c.longitude + dLng },
    { latitude: c.latitude - dLat, longitude: c.longitude - dLng },
  ];
}

export default function NewSpot() {
  const { profile } = useAuth();
  const mapRef = useRef<MapView>(null);
  const [kind, setKind] = useState<SpotKind>('perimeter');
  const [points, setPoints] = useState<LatLng[]>([]);
  const [recording, setRecording] = useState(false);
  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState(profile?.city ?? '');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [locating, setLocating] = useState(false);
  // Remote spotting: a place name, "lat, lng" or a Google Maps link drops a pin to draw around.
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(null);

  useEffect(() => {
    getRoughPosition()
      .then((pos) => {
        if (!pos) return;
        mapRef.current?.animateToRegion({ latitude: pos.lat, longitude: pos.lng, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 0);
        // Prefill the city from where the user is standing.
        Location.reverseGeocodeAsync({ latitude: pos.lat, longitude: pos.lng })
          .then(([place]) => {
            const found = place?.city ?? place?.subregion ?? place?.region;
            if (found) setCity((cur) => cur || found);
          })
          .catch(() => {});
      })
      .catch(() => {});
    return () => watchRef.current?.remove();
  }, []);

  const minPoints = kind === 'perimeter' ? 3 : 2;
  const canSubmit = points.length >= minPoints && title.trim().length >= 3 && city.trim().length >= 2 && photos.length > 0 && !recording;

  function switchKind(k: SpotKind) {
    if (k === kind) return;
    stopRecording();
    setKind(k);
    setPoints([]);
  }

  async function startRecording() {
    if (!(await ensureLocationPermission())) return Alert.alert('Location needed', 'Allow location to record a path.');
    setPoints([]);
    setRecording(true);
    watchRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 2000 },
      (loc) => {
        if (loc.coords.accuracy != null && loc.coords.accuracy > 30) return; // skip noisy fixes
        const p = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
        setPoints((cur) => [...cur, p]);
        mapRef.current?.animateCamera({ center: p }, { duration: 300 });
      },
    );
  }

  function stopRecording() {
    watchRef.current?.remove();
    watchRef.current = null;
    setRecording(false);
  }

  async function currentPoint(): Promise<LatLng | null> {
    setLocating(true);
    try {
      const fix = await getFix();
      const p = { latitude: fix.lat, longitude: fix.lng };
      mapRef.current?.animateToRegion({ ...p, latitudeDelta: 0.003, longitudeDelta: 0.003 });
      return p;
    } catch (e) {
      Alert.alert('Location', errorMessage(e));
      return null;
    } finally {
      setLocating(false);
    }
  }

  async function addMyLocation() {
    const p = await currentPoint();
    if (p) setPoints((cur) => [...cur, p]);
  }

  async function areaAroundMe() {
    const p = await currentPoint();
    if (p) setPoints(squareAround(p, AROUND_ME_HALF_SIDE_M));
  }

  async function findPlace() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const place = await resolvePlace(q);
      if (!place) {
        Alert.alert('Not found', 'Try a place name with the city, a Google Maps link, or coordinates like "17.3850, 78.4867".');
        return;
      }
      const p = { latitude: place.latitude, longitude: place.longitude };
      setPin(p);
      mapRef.current?.animateToRegion({ ...p, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 400);
      const found = await cityAt(p);
      if (found) setCity(found);
    } catch (e) {
      Alert.alert('Search', errorMessage(e));
    } finally {
      setSearching(false);
    }
  }

  function areaAroundPin() {
    if (pin) setPoints(squareAround(pin, AROUND_ME_HALF_SIDE_M));
  }

  async function addPhoto(source: 'camera' | 'library') {
    try {
      const uri = await pickPhoto(source);
      if (uri) setPhotos((cur) => [...cur, uri].slice(0, MAX_PHOTOS));
    } catch (e) {
      Alert.alert('Photo', errorMessage(e));
    }
  }

  /** Warns when an existing spot is within ~100 m, so people join it instead of duplicating. */
  async function confirmNotDuplicate(): Promise<boolean> {
    const c = {
      lat: points.reduce((a, p) => a + p.latitude, 0) / points.length,
      lng: points.reduce((a, p) => a + p.longitude, 0) / points.length,
    };
    const { data } = await supabase.rpc('spots_nearby', { p_lat: c.lat, p_lng: c.lng, p_radius_km: 0.1 });
    const near = (data as { id: string; title: string }[] | null)?.[0];
    if (!near) return true;
    return new Promise((resolve) =>
      Alert.alert('Already spotted?', `“${near.title}” is right here. You can open it and organize a cleanup there instead.`, [
        { text: 'Open it', onPress: () => { resolve(false); router.replace(`/spot/${near.id}`); } },
        { text: 'Register mine anyway', onPress: () => resolve(true) },
      ]),
    );
  }

  async function submit() {
    if (!(await confirmNotDuplicate())) return;
    setBusy(true);
    try {
      setStatus('Saving spot…');
      const { data: spotId, error } = await supabase.rpc('create_spot', {
        p_title: title.trim(),
        p_description: description.trim(),
        p_city: city.trim(),
        p_kind: kind,
        p_coords: toGeoJsonCoords(points),
      });
      if (error) throw error;

      // The spot is saved now; a failed photo shouldn't lose it or tempt a duplicate.
      const here = await getRoughPosition().catch(() => null);
      let failed = 0;
      for (let i = 0; i < photos.length; i++) {
        setStatus(`Uploading photo ${i + 1} of ${photos.length}…`);
        await addSpotPhoto(spotId, photos[i], here).catch(() => failed++);
      }
      router.replace(`/spot/${spotId}`);
      if (failed) {
        Alert.alert(
          'Spot saved ✅',
          `${failed} photo${failed > 1 ? 's' : ''} didn’t upload (weak network?). Tap “Add photo” on the spot to try again.`,
        );
      }
    } catch (e) {
      Alert.alert('Could not save spot', errorMessage(e));
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: spacing.xxl }} keyboardShouldPersistTaps="handled">
      <View style={styles.kindRow}>
        <KindButton icon="shapes-outline" label="Area" sub="Tap the corners" active={kind === 'perimeter'} onPress={() => switchKind('perimeter')} />
        <KindButton icon="walk-outline" label="Path" sub="Walk or tap a route" active={kind === 'path'} onPress={() => switchKind('path')} />
      </View>

      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          provider={MAP_PROVIDER}
          style={StyleSheet.absoluteFill}
          initialRegion={{ ...MUMBAI, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
          showsUserLocation
          mapType="hybrid"
          onPress={(e) => {
            // Read the coordinate now — the event object is recycled before the state updater runs.
            const c = e.nativeEvent?.coordinate;
            if (!recording && c) setPoints((cur) => [...cur, c]);
          }}
        >
          {kind === 'perimeter' && points.length >= 3 && (
            <Polygon coordinates={points} strokeColor={colors.accent} fillColor={colors.accent + '44'} strokeWidth={2} />
          )}
          {(kind === 'path' || points.length < 3) && points.length >= 2 && (
            <Polyline coordinates={points} strokeColor={colors.accent} strokeWidth={4} />
          )}
          {pin && !recording && (
            <Marker coordinate={pin} anchor={{ x: 0.5, y: 0.5 }} draggable onDragEnd={(e) => setPin(e.nativeEvent.coordinate)}>
              <View style={styles.pin}>
                <Ionicons name="location" size={18} color="#fff" />
              </View>
            </Marker>
          )}
          {!recording &&
            points.map((p, i) => (
              <Marker
                key={i}
                coordinate={p}
                anchor={{ x: 0.5, y: 0.5 }}
                draggable
                onDragEnd={(e) => {
                  const c = e.nativeEvent.coordinate;
                  setPoints((cur) => cur.map((x, j) => (j === i ? c : x)));
                }}
              >
                <View style={styles.vertex} />
              </Marker>
            ))}
        </MapView>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={findPlace}
            placeholder="Search a place or paste a Maps link"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
          {searching ? (
            <ActivityIndicator color={colors.primary} />
          ) : query ? (
            <Pressable hitSlop={8} onPress={() => { setQuery(''); setPin(null); }}>
              <Ionicons name="close-circle" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.mapHint} pointerEvents="none">
          <Text style={styles.mapHintText}>
            {recording
              ? `Recording… ${points.length} points`
              : kind === 'perimeter'
                ? points.length < 3
                  ? pin
                    ? `Tap the corners around the pin · ${points.length}/3`
                    : `Tap the corners of the area · ${points.length}/3`
                  : 'Drag a corner to adjust'
                : points.length < 2
                  ? 'Tap along the path, or record your walk'
                  : `${points.length} points`}
          </Text>
        </View>
      </View>

      <View style={styles.mapTools}>
        {kind === 'perimeter' && points.length === 0 ? (
          pin ? (
            <Button title="Area around pin" icon="scan-outline" onPress={areaAroundPin} style={{ flex: 1 }} />
          ) : (
            <Button title="Area around me" icon="scan-outline" onPress={areaAroundMe} loading={locating} style={{ flex: 1 }} />
          )
        ) : kind === 'path' ? (
          <Button
            title={recording ? 'Stop recording' : 'Record my walk'}
            icon={recording ? 'stop-circle' : 'radio-button-on'}
            variant={recording ? 'danger' : 'primary'}
            onPress={recording ? stopRecording : startRecording}
            style={{ flex: 1 }}
          />
        ) : null}
        <Button
          title="My location"
          icon="locate"
          variant={kind === 'perimeter' && points.length > 0 ? 'primary' : 'secondary'}
          onPress={addMyLocation}
          loading={locating}
          disabled={recording}
          style={{ flex: 1 }}
        />
      </View>
      {points.length > 0 && !recording && (
        <View style={styles.editRow}>
          <Text style={styles.editCount}>{points.length} {points.length === 1 ? 'point' : 'points'}</Text>
          <Pressable hitSlop={8} onPress={() => setPoints((p) => p.slice(0, -1))} style={styles.editBtn}>
            <Ionicons name="arrow-undo" size={16} color={colors.primary} />
            <Text style={styles.editText}>Undo</Text>
          </Pressable>
          <Pressable hitSlop={8} onPress={() => setPoints([])} style={styles.editBtn}>
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={[styles.editText, { color: colors.danger }]}>Clear</Text>
          </Pressable>
        </View>
      )}

      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <Field label="Name this spot" value={title} onChangeText={setTitle} placeholder="e.g. Juhu Koliwada shore" maxLength={80} />
        <Field label="City" value={city} onChangeText={setCity} placeholder="Mumbai" maxLength={60} />
        <Field
          label="What does it look like now?"
          value={description}
          onChangeText={setDescription}
          placeholder="Plastic bottles along the tide line, thermocol near the jetty…"
          multiline
          maxLength={1000}
        />

        <View style={{ gap: spacing.sm }}>
          <Text style={text.h3}>Photos ({photos.length}/{MAX_PHOTOS})</Text>
          <Text style={text.muted}>Add at least one photo showing the current state.</Text>
          <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }}>
            {photos.map((uri, i) => (
              <Pressable key={uri} onLongPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))}>
                <Image source={uri} style={styles.thumb} contentFit="cover" />
              </Pressable>
            ))}
            {photos.length < MAX_PHOTOS && (
              <>
                <Pressable style={[styles.thumb, styles.addThumb]} onPress={() => addPhoto('camera')}>
                  <Ionicons name="camera" size={26} color={colors.primary} />
                  <Text style={styles.addText}>Camera</Text>
                </Pressable>
                <Pressable style={[styles.thumb, styles.addThumb]} onPress={() => addPhoto('library')}>
                  <Ionicons name="images" size={26} color={colors.primary} />
                  <Text style={styles.addText}>Gallery</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
          {photos.length > 0 && <Text style={styles.small}>Long-press a photo to remove it.</Text>}
        </View>

        {status ? <Text style={text.muted}>{status}</Text> : null}
        <Button title="Register spot" icon="flag" onPress={submit} loading={busy} disabled={!canSubmit} />
      </View>
    </ScrollView>
  );
}

function KindButton({ icon, label, sub, active, onPress }: { icon: 'shapes-outline' | 'walk-outline'; label: string; sub: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.kind, active && styles.kindActive]}>
      <Ionicons name={icon} size={22} color={active ? '#fff' : colors.primary} />
      <View>
        <Text style={[styles.kindLabel, active && { color: '#fff' }]}>{label}</Text>
        <Text style={[styles.kindSub, active && { color: '#ffffffcc' }]}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kindRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  kind: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  kindActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  kindLabel: { fontWeight: '700', fontSize: 16, color: colors.text },
  kindSub: { fontSize: 12, color: colors.muted },
  search: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: spacing.md, height: 44, elevation: 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  editCount: { flex: 1, fontSize: 13, color: colors.muted },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  pin: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  mapWrap: { height: 380, marginHorizontal: spacing.lg, borderRadius: radius.lg, overflow: 'hidden' },
  mapHint: { position: 'absolute', bottom: spacing.sm, alignSelf: 'center', backgroundColor: '#000000aa', borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  mapHintText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  vertex: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent, borderWidth: 2, borderColor: '#fff' },
  mapTools: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  thumb: { width: 96, height: 96, borderRadius: radius.md },
  addThumb: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.primarySoft },
  addText: { fontSize: 12, color: colors.primary, fontWeight: '600' },
  small: { fontSize: 12, color: colors.muted },
});
