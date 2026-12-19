import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';

import { EventCard } from '@/components/EventCard';
import { regionFor, SpotShape } from '@/components/SpotShape';
import { STATUS_LABEL } from '@/components/SpotCard';
import { Badge, Button, Row, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getRoughPosition } from '@/lib/location';
import { addSpotPhoto, deletePhotoFolder, pickPhoto, usePhotoUrl } from '@/lib/photos';
import { reportOrBlock } from '@/lib/report';
import { spotMessage } from '@/lib/share';
import { errorMessage, supabase } from '@/lib/supabase';
import { MAP_PROVIDER } from '@/lib/maps';
import { colors, formatSize, radius, spacing, WASTE_LABEL } from '@/lib/theme';
import { spotCoordinates, type KonaEvent, type Spot } from '@/lib/types';

export default function SpotDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [events, setEvents] = useState<KonaEvent[]>([]);
  const [uploading, setUploading] = useState(false);

  const loadPhotos = useCallback(
    () =>
      supabase
        .from('spot_photos')
        .select('storage_path')
        .eq('spot_id', id)
        .order('created_at')
        .then(({ data }) => setPhotos((data ?? []).map((p) => p.storage_path))),
    [id],
  );

  useFocusEffect(
    useCallback(() => {
      supabase.from('spots_view').select('*').eq('id', id).single().then(({ data }) => setSpot(data as Spot));
      loadPhotos();
      supabase
        .from('events_view')
        .select('*')
        .eq('spot_id', id)
        .neq('status', 'cancelled')
        .order('starts_at', { ascending: false })
        .then(({ data }) => setEvents((data as KonaEvent[]) ?? []));
    }, [id, loadPhotos]),
  );

  if (!spot) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;

  const coords = spotCoordinates(spot);
  const open = events.filter((e) => e.status === 'scheduled' || e.status === 'live');
  const mine = spot.created_by === session?.user.id;

  const share = () => Share.share({ message: spotMessage(spot) });

  async function addPhoto(source: 'camera' | 'library') {
    try {
      const uri = await pickPhoto(source);
      if (!uri) return;
      setUploading(true);
      await addSpotPhoto(spot!.id, uri, await getRoughPosition().catch(() => null));
      await loadPhotos();
    } catch (e) {
      Alert.alert('Photo didn’t upload', errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  function deleteSpot() {
    Alert.alert('Delete this spot?', 'Its photos will be removed too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('delete_spot', { p_spot_id: spot!.id });
          if (error) return Alert.alert('Could not delete', errorMessage(error));
          await deletePhotoFolder(`${session!.user.id}/spots/${spot!.id}`).catch(() => {});
          router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: spacing.xxl }}>
      <Stack.Screen
        options={{
          title: spot.title,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <Pressable onPress={share} hitSlop={10} accessibilityLabel="Share spot">
                <Ionicons name="share-social-outline" size={22} color={colors.primary} />
              </Pressable>
              {mine ? (
                events.length === 0 && (
                  <Pressable onPress={deleteSpot} hitSlop={10} accessibilityLabel="Delete spot">
                    <Ionicons name="trash-outline" size={22} color={colors.danger} />
                  </Pressable>
                )
              ) : (
                <Pressable
                  onPress={() => reportOrBlock({ targetType: 'spot', targetId: spot.id, authorId: spot.created_by, authorName: spot.created_by_name, onBlocked: () => router.back() })}
                  hitSlop={10}
                  accessibilityLabel="Report spot or block user"
                >
                  <Ionicons name="flag-outline" size={22} color={colors.muted} />
                </Pressable>
              )}
            </View>
          ),
        }}
      />
      <View style={styles.map}>
        <MapView provider={MAP_PROVIDER} style={StyleSheet.absoluteFill} initialRegion={regionFor(coords)} mapType="hybrid">
          <SpotShape spot={spot} />
        </MapView>
      </View>

      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Badge label={STATUS_LABEL[spot.status]} color={colors.spot[spot.status]} />
        <Text style={text.h1}>{spot.title}</Text>
        <Row icon="location-outline" text={`${spot.city} · ${formatSize(spot.kind, spot.size_m)}`} />
        <Row icon="eye-outline" text={`Spotted by ${spot.created_by_name ?? 'a Kona member'} on ${new Date(spot.created_at).toLocaleDateString('en-IN')}`} />
        {spot.waste_type && spot.waste_type !== 'other' ? <Row icon="trash-outline" text={`Mostly ${WASTE_LABEL[spot.waste_type].toLowerCase()}`} /> : null}
        {spot.description ? <Text style={text.body}>{spot.description}</Text> : null}

        {photos.length > 0 && (
          <ScrollView horizontal contentContainerStyle={{ gap: spacing.sm }} style={{ marginHorizontal: -spacing.lg }}>
            <View style={{ width: spacing.lg - spacing.sm }} />
            {photos.map((p) => (
              <SpotPhoto key={p} path={p} />
            ))}
            <View style={{ width: spacing.lg - spacing.sm }} />
          </ScrollView>
        )}

        {spot.status !== 'cleaned' && (
          <Button
            title={photos.length ? 'Add a newer photo' : 'Add photo'}
            icon="camera-outline"
            variant="secondary"
            loading={uploading}
            onPress={() =>
              Alert.alert('Add a photo', 'Show how this spot looks now.', [
                { text: 'Camera', onPress: () => addPhoto('camera') },
                { text: 'Gallery', onPress: () => addPhoto('library') },
                { text: 'Cancel', style: 'cancel' },
              ])
            }
          />
        )}

        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          <Text style={text.h2}>Cleanups</Text>
          {open.length === 0 && spot.status !== 'cleaned' && (
            <Text style={text.muted}>No cleanup planned yet. Rally people and organize one!</Text>
          )}
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
          <Button
            title={spot.status === 'cleaned' ? 'Organize another cleanup' : 'Organize a cleanup here'}
            icon="calendar"
            onPress={() => router.push({ pathname: '/event/new', params: { spotId: spot.id, spotTitle: spot.title } })}
          />
        </View>
      </View>
    </ScrollView>
  );
}

function SpotPhoto({ path }: { path: string }) {
  const url = usePhotoUrl(path);
  return url ? <Image source={url} style={styles.photo} contentFit="cover" transition={150} /> : <View style={[styles.photo, { backgroundColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  map: { height: 240 },
  photo: { width: 200, height: 150, borderRadius: radius.md },
});
