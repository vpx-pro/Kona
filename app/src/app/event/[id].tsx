import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';

import { EVENT_STATUS } from '@/components/EventCard';
import { regionFor, SpotShape } from '@/components/SpotShape';
import { Badge, Button, Card, Field, Row, text } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getFix } from '@/lib/location';
import { pickPhoto, uploadPhoto, usePhotoUrl } from '@/lib/photos';
import { forgetReminders, remindMe } from '@/lib/reminders';
import { reportOrBlock } from '@/lib/report';
import { errorMessage, supabase } from '@/lib/supabase';
import { MAP_PROVIDER } from '@/lib/maps';
import { colors, formatHours, formatWhen, GET_KONA_URL, radius, spacing } from '@/lib/theme';
import { spotCoordinates, type KonaEvent, type Participation, type Spot } from '@/lib/types';

type RosterRow = {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  minutes: number | null;
};

const CHECKIN_EARLY_MS = 30 * 60 * 1000;

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const uid = session?.user.id;
  const leadOf = profile?.group_lead ? profile.group_id : null;
  const [event, setEvent] = useState<KonaEvent | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [me, setMe] = useState<Participation | null>(null);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [kg, setKg] = useState('');
  const [bags, setBags] = useState('');

  const load = useCallback(async () => {
    const { data: ev } = await supabase.from('events_view').select('*').eq('id', id).single();
    if (!ev) return;
    setEvent(ev as KonaEvent);
    const [{ data: sp }, { data: part }] = await Promise.all([
      supabase.from('spots_view').select('*').eq('id', ev.spot_id).single(),
      supabase.from('event_participants').select('event_id,user_id,joined_at,checked_in_at,checked_out_at,minutes').eq('event_id', id).eq('user_id', uid!).maybeSingle(),
    ]);
    setSpot(sp as Spot);
    setMe(part as Participation | null);
    // The organizer, or a lead of the group the cleanup is run under, runs the event.
    if (ev.organizer_id === uid || (ev.group_id && ev.group_id === leadOf)) {
      const { data: r } = await supabase.rpc('event_roster', { p_event_id: id });
      setRoster((r as RosterRow[]) ?? []);
    }
  }, [id, uid, leadOf]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Tick once a minute so the timer and check-in window stay current.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert('Hmm', errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const join = () =>
    run('join', async () => {
      const { error } = await supabase.rpc('join_event', { p_event_id: id });
      if (error) throw error;
      if (event) remindMe(event);
    });

  const leave = () =>
    Alert.alert('Leave this cleanup?', 'Your spot will open up for someone else.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () =>
          run('leave', async () => {
            const { error } = await supabase.rpc('leave_event', { p_event_id: id });
            if (error) throw error;
            forgetReminders(id);
          }),
      },
    ]);

  const checkIn = () =>
    run('checkin', async () => {
      const fix = await getFix();
      const { error } = await supabase.rpc('check_in', { p_event_id: id, p_lat: fix.lat, p_lng: fix.lng, p_accuracy_m: fix.accuracy });
      if (error) throw error;
    });

  const checkOut = () =>
    Alert.alert('Check out now?', 'Your hours stop counting when you check out.', [
      { text: 'Not yet', style: 'cancel' },
      {
        text: 'Check out',
        onPress: () =>
          run('checkout', async () => {
            const fix = await getFix();
            const { data, error } = await supabase.rpc('check_out', { p_event_id: id, p_lat: fix.lat, p_lng: fix.lng, p_accuracy_m: fix.accuracy });
            if (error) throw error;
            Alert.alert('Thank you! 🌊', `You gave ${formatHours(data as number)} to a cleaner ${event?.city ?? 'city'}.`);
          }),
      },
    ]);

  const saveWaste = () =>
    run('waste', async () => {
      const kgNum = parseFloat(kg.replace(',', '.'));
      const bagsNum = parseInt(bags, 10);
      if (!(kgNum >= 0) && !(bagsNum >= 0)) throw new Error('Enter the kilos or the number of bags.');
      const { error } = await supabase.rpc('record_waste', {
        p_event_id: id,
        p_kg: Number.isFinite(kgNum) ? kgNum : null,
        p_bags: Number.isFinite(bagsNum) ? bagsNum : null,
      });
      if (error) throw error;
      setKg('');
      setBags('');
    });

  const takeEventPhoto = (which: 'before' | 'after') =>
    run(which, async () => {
      const uri = await pickPhoto('camera');
      if (!uri) return;
      // Fix first so the photo is pinned where it was taken, then upload.
      const fix = await getFix();
      const path = await uploadPhoto(uri, `events/${id}`);
      const { error } = await supabase.rpc('set_event_photo', {
        p_event_id: id,
        p_which: which,
        p_storage_path: path,
        p_lat: fix.lat,
        p_lng: fix.lng,
        p_accuracy_m: fix.accuracy,
      });
      if (error) throw error;
      if (which === 'after') Alert.alert('Cleanup complete! 🎉', 'Volunteer hours are now verified.');
    });

  const cancel = () =>
    Alert.alert('Cancel this cleanup?', 'Volunteers who joined will see it as cancelled.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel cleanup',
        style: 'destructive',
        onPress: () =>
          run('cancel', async () => {
            const { error } = await supabase.rpc('cancel_event', { p_event_id: id });
            if (error) throw error;
            forgetReminders(id);
          }),
      },
    ]);

  if (!event || !spot) return <ActivityIndicator style={{ marginTop: 48 }} color={colors.primary} />;

  const isOrganizer = event.organizer_id === uid;
  const canRun = isOrganizer || (!!event.group_id && event.group_id === leadOf);
  const start = new Date(event.starts_at).getTime();
  const end = new Date(event.ends_at).getTime();
  const open = event.status === 'scheduled' || event.status === 'live';
  const checkInOpen = open && now >= start - CHECKIN_EARLY_MS && now <= end;
  const checkOutOpen = now <= end + 2 * 3600 * 1000;
  const full = event.joined_count >= event.max_volunteers;
  const st = EVENT_STATUS[event.status];

  const share = () =>
    Share.share({
      message:
        `Join me for a cleanup with Kona 🌊\n\n${event.title}\n📍 ${spot.title}, ${spot.city}\n🗓 ${formatWhen(event.starts_at, event.ends_at)}` +
        (event.meeting_point ? `\n🚩 Meet: ${event.meeting_point}` : '') +
        (event.group_name ? `\n🤝 With ${event.group_name}` : '') +
        `\n\nMap: https://maps.google.com/?q=${event.lat},${event.lng}\nGet the Kona app: ${GET_KONA_URL}\n\n#LeaveCleaner #HarKonaSaaf`,
    });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Stack.Screen
        options={{
          title: event.title,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <Pressable onPress={share} hitSlop={10} accessibilityLabel="Share cleanup">
                <Ionicons name="share-social-outline" size={22} color={colors.primary} />
              </Pressable>
              {!isOrganizer && (
                <Pressable
                  onPress={() => reportOrBlock({ targetType: 'event', targetId: event.id, authorId: event.organizer_id, authorName: event.organizer_name, onBlocked: () => router.back() })}
                  hitSlop={10}
                  accessibilityLabel="Report cleanup or block user"
                >
                  <Ionicons name="flag-outline" size={22} color={colors.muted} />
                </Pressable>
              )}
            </View>
          ),
        }}
      />
      <View style={{ height: 200 }}>
        <MapView provider={MAP_PROVIDER} style={StyleSheet.absoluteFill} initialRegion={regionFor(spotCoordinates(spot))} mapType="hybrid" showsUserLocation>
          <SpotShape spot={spot} />
        </MapView>
      </View>

      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Badge label={st.label} color={st.color} />
        <Text style={text.h1}>{event.title}</Text>
        <Pressable onPress={() => router.push(`/spot/${spot.id}`)}>
          <Row icon="location-outline" text={`${spot.title} · ${spot.city}`} />
        </Pressable>
        <Row icon="time-outline" text={formatWhen(event.starts_at, event.ends_at)} />
        {event.meeting_point && <Row icon="flag-outline" text={`Meet: ${event.meeting_point}`} />}
        <Row icon="people-outline" text={`${event.joined_count}/${event.max_volunteers} volunteers · organized by ${isOrganizer ? 'you' : event.organizer_name ?? 'organizer'}`} />
        {event.group_name && event.group_id && (
          <Pressable onPress={() => router.push(`/group/${event.group_id}`)}>
            <Row icon="people-circle-outline" text={`With ${event.group_name}`} />
          </Pressable>
        )}
        <Pressable
          onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${event.lat},${event.lng}`)}
        >
          <Row icon="navigate-outline" text="Get directions" />
        </Pressable>
        {event.description && <Text style={text.body}>{event.description}</Text>}

        {/* Volunteer action card */}
        {event.status !== 'cancelled' && (
          <Card style={{ marginTop: spacing.sm }}>
            {!me ? (
              open ? (
                <>
                  <Text style={text.h3}>{full ? 'This cleanup is full' : 'Join this cleanup'}</Text>
                  <Text style={text.muted}>Check in on site with GPS when it starts. Your hours are tracked automatically.</Text>
                  <Button title="Join" icon="hand-left" onPress={join} loading={busy === 'join'} disabled={full} />
                </>
              ) : (
                <Text style={text.muted}>This cleanup has finished.</Text>
              )
            ) : !me.checked_in_at ? (
              <>
                <Text style={text.h3}>You’re in! ✅</Text>
                {checkInOpen ? (
                  <>
                    <Text style={text.muted}>You need to be inside the cleanup area to check in.</Text>
                    <Button title="Check in here" icon="location" onPress={checkIn} loading={busy === 'checkin'} />
                  </>
                ) : now < start - CHECKIN_EARLY_MS ? (
                  <Text style={text.muted}>
                    Check-in opens at{' '}
                    {new Date(start - CHECKIN_EARLY_MS).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.
                  </Text>
                ) : (
                  <Text style={text.muted}>Check-in for this cleanup has closed.</Text>
                )}
                {!isOrganizer && open && <Button title="Leave cleanup" variant="ghost" onPress={leave} loading={busy === 'leave'} />}
              </>
            ) : !me.checked_out_at ? (
              <>
                <Text style={text.h3}>Checked in · {formatHours(Math.max(0, Math.floor((now - new Date(me.checked_in_at).getTime()) / 60000)))}</Text>
                <Text style={text.muted}>Check out from inside the area when you’re done.</Text>
                {checkOutOpen ? (
                  <Button title="Check out" icon="log-out-outline" onPress={checkOut} loading={busy === 'checkout'} />
                ) : (
                  <Text style={text.muted}>Check-out closed 2 hours after the end.</Text>
                )}
              </>
            ) : (
              <>
                <Text style={text.h3}>You gave {formatHours(me.minutes ?? 0)} 🌱</Text>
                <Text style={text.muted}>
                  {event.after_photo_path ? 'Verified with before/after photos.' : 'Hours will be verified once the organizer adds the after photo.'}
                </Text>
              </>
            )}
          </Card>
        )}

        {me && open && (
          <Button title="Invite friends" icon="logo-whatsapp" variant="secondary" onPress={share} />
        )}

        {/* Before / after */}
        {(event.before_photo_path || canRun) && event.status !== 'cancelled' && (
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            <Text style={text.h2}>Before & after</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <ProofPhoto label="Before" path={event.before_photo_path} at={event.before_photo_at} />
              <ProofPhoto label="After" path={event.after_photo_path} at={event.after_photo_at} />
            </View>
            {canRun && open && (
              <>
                {!event.before_photo_path ? (
                  <Button
                    title="Take before photo"
                    icon="camera"
                    onPress={() => takeEventPhoto('before')}
                    loading={busy === 'before'}
                    disabled={!checkInOpen}
                  />
                ) : (
                  <Button title="Take after photo & finish" icon="camera" onPress={() => takeEventPhoto('after')} loading={busy === 'after'} />
                )}
                <Text style={styles.small}>
                  {!checkInOpen && !event.before_photo_path
                    ? 'You can take the before photo from 30 minutes before the start, inside the area.'
                    : 'Photos are pinned with your GPS location and must be taken inside the area.'}
                </Text>
              </>
            )}
          </View>
        )}

        {/* What was collected */}
        {event.after_photo_path && (
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            <Text style={text.h2}>Collected</Text>
            {event.waste_kg != null || event.waste_bags != null ? (
              <View style={styles.wasteRow}>
                <Stat value={event.waste_kg != null ? `${event.waste_kg} kg` : '—'} label="waste removed" />
                <Stat value={event.waste_bags != null ? String(event.waste_bags) : '—'} label="bags filled" />
                <Stat value={String(roster.length || event.joined_count)} label="volunteers" />
              </View>
            ) : (
              !canRun && <Text style={text.muted}>The organizer hasn’t added the total yet.</Text>
            )}
            {canRun && now <= end + 48 * 3600 * 1000 && (
              <Card>
                <Text style={text.h3}>{event.waste_kg != null || event.waste_bags != null ? 'Update the total' : 'How much did you collect?'}</Text>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Kilos (approx.)" value={kg} onChangeText={setKg} keyboardType="decimal-pad" placeholder={event.waste_kg != null ? String(event.waste_kg) : 'e.g. 25'} maxLength={7} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Bags" value={bags} onChangeText={(v) => setBags(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={event.waste_bags != null ? String(event.waste_bags) : 'e.g. 6'} maxLength={4} />
                  </View>
                </View>
                <Text style={styles.small}>No scale? A full 60 L garbage bag of mixed plastic is roughly 4–5 kg.</Text>
                <Button title="Save" onPress={saveWaste} loading={busy === 'waste'} disabled={!kg && !bags} />
              </Card>
            )}
          </View>
        )}

        {/* Organizer roster */}
        {canRun && (
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            <Text style={text.h2}>Volunteers ({roster.length})</Text>
            {roster.map((r) => (
              <View key={r.user_id} style={styles.rosterRow}>
                <Ionicons
                  name={r.checked_out_at ? 'checkmark-done-circle' : r.checked_in_at ? 'radio-button-on' : 'ellipse-outline'}
                  size={20}
                  color={r.checked_out_at ? colors.success : r.checked_in_at ? colors.accent : colors.muted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rosterName}>{r.full_name ?? 'Volunteer'}{r.user_id === uid ? ' (you)' : ''}</Text>
                  <Text style={styles.small}>
                    {r.checked_out_at ? `Done · ${formatHours(r.minutes ?? 0)}` : r.checked_in_at ? 'On site' : 'Not checked in'}
                  </Text>
                </View>
                {r.phone && r.user_id !== uid && (
                  <Pressable onPress={() => Linking.openURL(`tel:${r.phone}`)} hitSlop={8}>
                    <Ionicons name="call" size={20} color={colors.primary} />
                  </Pressable>
                )}
              </View>
            ))}
            {event.status === 'scheduled' && now < start && (
              <Button title="Cancel cleanup" variant="ghost" onPress={cancel} loading={busy === 'cancel'} />
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

function ProofPhoto({ label, path, at }: { label: string; path: string | null; at: string | null }) {
  const url = usePhotoUrl(path);
  return (
    <View style={{ flex: 1, gap: 4 }}>
      {url ? (
        <Image source={url} style={styles.proof} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.proof, styles.proofEmpty]}>
          <Ionicons name="image-outline" size={28} color={colors.muted} />
        </View>
      )}
      <Text style={styles.proofLabel}>
        {label}
        {at ? ` · ${new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  proof: { width: '100%', aspectRatio: 1, borderRadius: radius.md },
  proofEmpty: { backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  proofLabel: { fontSize: 13, fontWeight: '600', color: colors.text },
  small: { fontSize: 12, color: colors.muted },
  wasteRow: { flexDirection: 'row', gap: spacing.sm },
  stat: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.primaryDark },
  rosterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  rosterName: { fontSize: 15, fontWeight: '600', color: colors.text },
});
