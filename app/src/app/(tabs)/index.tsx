import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AreaPill, ChooseAreaScreen } from '@/components/AreaPicker';
import { EventCard } from '@/components/EventCard';
import { Button, Row, text } from '@/components/ui';
import { RISHIKESH, useArea, type Area } from '@/lib/area';
import { useAuth } from '@/lib/auth';
import { useGroup } from '@/lib/groups';
import { distanceKm } from '@/lib/location';
import { MAP_PROVIDER } from '@/lib/maps';
import { cleanupsNear, groupsIn, impactNear, spotsNear } from '@/lib/nearby';
import { usePhotoUrl } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { colors, formatDistance, formatHours, formatWhen, radius, spacing } from '@/lib/theme';
import type { Group, Impact, KonaEvent, Spot } from '@/lib/types';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Panel = 'hotspots' | 'join' | 'spot' | 'groups';

const TILES: { key: Panel; label: string; icon: IconName }[] = [
  { key: 'hotspots', label: 'Hotspots', icon: 'location-outline' },
  { key: 'join', label: 'Join in', icon: 'calendar-outline' },
  { key: 'spot', label: 'Spot', icon: 'camera-outline' },
  { key: 'groups', label: 'Groups', icon: 'people-outline' },
];

const takePhoto = () => router.push({ pathname: '/spot/new', params: { camera: '1' } });

export default function HomeTab() {
  const { area, loading } = useArea();
  if (loading) return <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />;
  return area ? <Home area={area} /> : <ChooseAreaScreen />;
}

type Nearby = { for: Area; spots: Spot[]; cleanups: KonaEvent[]; groups: Group[]; impact: Impact | null };

function Home({ area }: { area: Area }) {
  const { session, profile } = useAuth();
  const uid = session?.user.id;
  const { cameFrom, goBack, stay, pick } = useArea();
  const myGroup = useGroup(profile?.group_id);
  const [panel, setPanel] = useState<Panel>('hotspots');
  const [loaded, setLoaded] = useState<Nearby | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mine, setMine] = useState<KonaEvent | null>(null);
  const [cleaned, setCleaned] = useState<Spot | null>(null);

  const load = useCallback(async () => {
    try {
      const [spots, cleanups, groups, impact] = await Promise.all([spotsNear(area), cleanupsNear(area), groupsIn(area), impactNear(area)]);
      setLoaded({ for: area, spots, cleanups, groups, impact });
      setFailed(false);
    } catch {
      setFailed(true);
    }
    if (!uid) return;
    const [next, done] = await Promise.all([myNextCleanup(uid), newlyCleaned(uid)]);
    setMine(next);
    setCleaned(done);
  }, [area, uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Back in signal: fill the page without anyone having to tap.
  useEffect(() => {
    if (!failed) return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [failed, load]);

  // Never show one city's numbers under another city's name.
  const data = loaded?.for === area ? loaded : null;
  const empty = !!data && data.spots.length === 0 && data.cleanups.length === 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={styles.header}>
          <AreaPill />
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/me')} style={styles.avatar}>
            <Text style={styles.avatarText}>{(profile?.full_name ?? 'K').trim().charAt(0).toUpperCase()}</Text>
          </Pressable>
        </View>

        {cameFrom && (
          <View style={styles.travel}>
            <Text style={styles.travelText}>You’re in {area.city} now</Text>
            <Pressable accessibilityRole="button" onPress={goBack} style={styles.travelBtn}>
              <Text style={styles.travelBtnText} numberOfLines={1}>Back to {cameFrom.city}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Stay here" onPress={stay} hitSlop={10}>
              <Ionicons name="close" size={20} color="#fff" />
            </Pressable>
          </View>
        )}

        {cleaned && (
          <View style={styles.cleaned}>
            <Pressable
              accessibilityRole="button"
              style={{ flex: 1 }}
              onPress={() => {
                router.push(`/spot/${cleaned.id}`);
                markCleanedSeen(uid, setCleaned);
              }}
            >
              <Text style={styles.cleanedTitle}>The spot you found is clean now</Text>
              <Text style={styles.cleanedBody}>{cleaned.title}. See how it went.</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10} onPress={() => markCleanedSeen(uid, setCleaned)}>
              <Ionicons name="close" size={20} color="#14532D" />
            </Pressable>
          </View>
        )}

        {empty ? (
          <FirstHere area={area} onExample={() => pick(RISHIKESH)} />
        ) : (
          <>
            <Text style={styles.headline}>Which corner shall we clean today?</Text>

            <View style={styles.tiles}>
              {TILES.map((t) => {
                const on = panel === t.key;
                return (
                  <Pressable
                    key={t.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setPanel(t.key)}
                    style={[styles.tile, on && styles.tileOn]}
                  >
                    <Ionicons name={t.icon} size={26} color={on ? '#fff' : colors.text} />
                    <Text style={[styles.tileText, on && { color: '#fff' }]} numberOfLines={1}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {panel === 'spot' ? (
              <SpotPanel />
            ) : !data ? (
              <View style={[styles.panel, styles.panelCard, { alignItems: 'center', justifyContent: 'center' }]}>
                {failed ? (
                  <>
                    <Text style={text.muted}>Couldn’t load what’s around you.</Text>
                    <Button title="Try again" variant="ghost" onPress={load} />
                  </>
                ) : (
                  <ActivityIndicator color={colors.primary} />
                )}
              </View>
            ) : panel === 'hotspots' ? (
              <HotspotsPanel area={area} spots={data.spots} />
            ) : panel === 'join' ? (
              <JoinPanel area={area} event={data.cleanups[0]} more={data.cleanups.length - 1} />
            ) : (
              <GroupsPanel area={area} group={myGroup ?? data.groups[0]} mine={!!myGroup} more={data.groups.length} />
            )}
          </>
        )}

        {mine && (
          <View style={{ gap: spacing.md }}>
            <Text style={text.h2}>Your next cleanup</Text>
            <EventCard event={mine} showSpot />
          </View>
        )}

        {!!data?.spots.length && (
          <View style={{ gap: spacing.md }}>
            <Text style={text.h2}>Corners near you</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rail}>
              {data.spots.slice(0, 10).map((s) => (
                <SpotMini key={s.id} spot={s} from={area} />
              ))}
            </ScrollView>
          </View>
        )}

        {!empty && data?.impact && <Together city={area.city} impact={data.impact} />}
      </ScrollView>
    </SafeAreaView>
  );
}

/** A map region that holds the area and its nearest spots, with room for the pins. */
function around(area: Area, spots: Spot[]) {
  const lats = [area.latitude, ...spots.map((s) => s.lat)];
  const lngs = [area.longitude, ...spots.map((s) => s.lng)];
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.max((north - south) * 2, 0.02),
    longitudeDelta: Math.max((east - west) * 1.5, 0.02),
  };
}

function HotspotsPanel({ area, spots }: { area: Area; spots: Spot[] }) {
  const dirty = spots.filter((s) => s.status === 'reported').length;
  const planned = spots.filter((s) => s.status === 'scheduled').length;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/map')} style={[styles.panel, { overflow: 'hidden', backgroundColor: colors.primarySoft }]}>
      <View style={{ flex: 1 }} pointerEvents="none">
        <MapView
          key={`${area.label}-${spots.length}`}
          provider={MAP_PROVIDER}
          liteMode
          style={StyleSheet.absoluteFill}
          toolbarEnabled={false}
          initialRegion={around(area, spots.filter((s, i) => i < 3 || distanceKm(area, { latitude: s.lat, longitude: s.lng }) < 5))}
        >
          {spots.map((s) => (
            <Marker key={s.id} coordinate={{ latitude: s.lat, longitude: s.lng }} pinColor={colors.spot[s.status]} />
          ))}
        </MapView>
      </View>
      <View style={styles.mapFoot}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.mapFootTitle}>
            {dirty > 0 ? `${dirty} ${dirty === 1 ? 'hotspot needs' : 'hotspots need'} cleaning` : planned > 0 ? 'Every hotspot has a plan' : 'All clean around here'}
          </Text>
          <Text style={styles.mapFootSub}>
            {spots.length} spotted here, {planned} planned
          </Text>
        </View>
        <View style={styles.go}>
          <Ionicons name="chevron-forward" size={22} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

function JoinPanel({ area, event, more }: { area: Area; event: KonaEvent | undefined; more: number }) {
  if (!event) {
    return (
      <View style={[styles.panel, styles.panelCard]}>
        <View style={{ gap: spacing.xs }}>
          <Text style={styles.panelTitle}>Nobody has planned one yet</Text>
          <Text style={text.muted}>Pick a hotspot near {area.city}, choose a time, and invite people.</Text>
        </View>
        <Button title="Find a hotspot to clean" icon="map-outline" onPress={() => router.navigate('/map')} />
      </View>
    );
  }
  return (
    <View style={[styles.panel, styles.panelCard]}>
      <View style={{ gap: 6 }}>
        <Text style={styles.tag}>{event.status === 'live' ? 'Happening now' : 'Next cleanup'}</Text>
        <Text style={styles.panelTitle} numberOfLines={1}>{event.spot_title}</Text>
        <Row icon="time-outline" text={formatWhen(event.starts_at, event.ends_at)} />
        <Row
          icon="people-outline"
          text={`${event.joined_count} of ${event.max_volunteers} going · ${formatDistance(distanceKm(area, { latitude: event.lat, longitude: event.lng }))} away`}
        />
      </View>
      <View style={{ gap: spacing.xs }}>
        <Button title="See and join" onPress={() => router.push(`/event/${event.id}`)} />
        {more > 0 && (
          <Pressable accessibilityRole="button" onPress={() => router.navigate('/cleanups')} style={styles.textBtn}>
            <Text style={styles.link}>{more} more near you</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function SpotPanel() {
  return (
    <View style={[styles.panel, styles.panelCard, { backgroundColor: '#FEF3C7', borderColor: '#FEF3C7' }]}>
      <View style={{ gap: 6 }}>
        <Text style={styles.panelTitle}>Seen a mess? Show everyone.</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: '#4A3A12' }}>Take a photo and Kona marks the place. Any group or volunteer can clean it.</Text>
      </View>
      <View>
        <Button title="Take a photo" icon="camera-outline" onPress={takePhoto} />
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/spot/new', params: { map: '1' } })} style={styles.textBtn}>
          <Text style={styles.link}>Mark it on the map instead</Text>
        </Pressable>
      </View>
    </View>
  );
}

function GroupsPanel({ area, group, mine, more }: { area: Area; group: Group | undefined; mine: boolean; more: number }) {
  return (
    <View style={[styles.panel, styles.panelCard]}>
      <View style={{ gap: spacing.xs }}>
        <Text style={styles.panelTitle}>{mine ? 'Your group' : group ? 'Clean with a group' : `No groups in ${area.city} yet`}</Text>
        <Text style={text.muted}>
          {group ? 'Your hours stay yours and count for the group too.' : 'You can still join any cleanup on your own.'}
        </Text>
      </View>
      {group && (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/group/${group.id}`)} style={styles.groupRow}>
          <Ionicons name="people-circle" size={36} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }} numberOfLines={1}>{group.name}</Text>
            <Text style={text.muted}>{group.city}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {!mine && <Button title="I have a code" variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/profile/edit')} />}
        <Button title={more > 1 ? `All ${more} groups` : 'All groups'} variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/groups')} />
      </View>
    </View>
  );
}

function FirstHere({ area, onExample }: { area: Area; onExample: () => void }) {
  return (
    <>
      <View style={styles.first}>
        <View style={styles.corner}>
          <Ionicons name="location" size={44} color={colors.amber} />
        </View>
        <Text style={[styles.headline, { color: '#fff' }]}>Put {area.city} on the map</Text>
        <Text style={{ fontSize: 16, lineHeight: 23, color: '#E6FFFA' }}>Nobody has marked a corner here yet. Yours can be the first.</Text>
        <Pressable accessibilityRole="button" onPress={takePhoto} style={({ pressed }) => [styles.amberBtn, pressed && { opacity: 0.85 }]}>
          <Ionicons name="camera-outline" size={20} color="#1F1300" />
          <Text style={styles.amberText}>Spot the first corner</Text>
        </Pressable>
      </View>
      {area.city !== RISHIKESH.city && (
        <Pressable accessibilityRole="button" onPress={onExample} style={styles.example}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>See Kona at work in Rishikesh</Text>
            <Text style={text.muted}>Look around before you start</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </Pressable>
      )}
    </>
  );
}

function SpotMini({ spot, from }: { spot: Spot; from: Area }) {
  const cover = usePhotoUrl(spot.cover_photo_path);
  const status = spot.status === 'reported' ? 'dirty' : spot.status === 'scheduled' ? 'planned' : 'clean';
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/spot/${spot.id}`)} style={styles.mini}>
      {cover ? <Image source={cover} style={styles.miniPhoto} contentFit="cover" transition={150} /> : <View style={[styles.miniPhoto, { backgroundColor: colors.border }]} />}
      <View style={{ padding: spacing.md, gap: 3 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }} numberOfLines={1}>{spot.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.spot[spot.status] }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>
            {formatDistance(distanceKm(from, { latitude: spot.lat, longitude: spot.lng }))} · {status}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function Together({ city, impact }: { city: string; impact: Impact }) {
  const kg = Math.round(Number(impact.waste_kg));
  return (
    <View style={styles.together}>
      <Text style={styles.togetherTitle}>{city}, together</Text>
      <View style={{ flexDirection: 'row' }}>
        {([['spotted', impact.spotted], ['planned', impact.planned], ['cleaned', impact.cleaned]] as const).map(([label, n]) => (
          <View key={label} style={{ flex: 1 }}>
            <Text style={styles.togetherValue}>{n}</Text>
            <Text style={styles.togetherLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.togetherLabel, { fontSize: 14, lineHeight: 20 }]}>
        {kg > 0
          ? `${kg.toLocaleString('en-IN')} kg collected, as reported by organizers, in ${formatHours(impact.verified_minutes)} of verified work.`
          : 'Finish a cleanup here and the kilos start counting.'}
      </Text>
    </View>
  );
}

/** The soonest open cleanup this person has joined, wherever it is. */
async function myNextCleanup(uid: string): Promise<KonaEvent | null> {
  const { data: parts } = await supabase.from('event_participants').select('event_id').eq('user_id', uid);
  const ids = (parts ?? []).map((p) => p.event_id);
  if (!ids.length) return null;
  const { data } = await supabase
    .from('events_view')
    .select('*')
    .in('id', ids)
    .in('status', ['scheduled', 'live'])
    .gte('ends_at', new Date().toISOString())
    .order('starts_at')
    .limit(1);
  return (data?.[0] as KonaEvent | undefined) ?? null;
}

const SEEN_KEY = 'kona.cleanedSeen.';

async function myCleaned(uid: string): Promise<Spot[]> {
  const { data } = await supabase.from('spots_view').select('*').eq('created_by', uid).eq('status', 'cleaned').order('created_at', { ascending: false });
  return (data as Spot[] | null) ?? [];
}

/** A spot this person found that has been cleaned since they last looked. */
async function newlyCleaned(uid: string): Promise<Spot | null> {
  const spots = await myCleaned(uid);
  if (!spots.length) return null;
  const seen = (await AsyncStorage.getItem(SEEN_KEY + uid).catch(() => null))?.split(',') ?? [];
  return spots.find((s) => !seen.includes(s.id)) ?? null;
}

function markCleanedSeen(uid: string | undefined, set: (s: Spot | null) => void) {
  set(null);
  if (!uid) return;
  myCleaned(uid)
    .then((spots) => AsyncStorage.setItem(SEEN_KEY + uid, spots.map((s) => s.id).join(',')))
    .catch(() => {});
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800', color: colors.primaryDark },
  headline: { fontSize: 31, lineHeight: 36, fontWeight: '900', color: colors.text, letterSpacing: -0.6 },
  travel: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primary, borderRadius: radius.lg, padding: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.md },
  travelText: { flex: 1, fontSize: 15, fontWeight: '700', color: '#fff' },
  travelBtn: { minHeight: 40, maxWidth: 160, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.primaryDark },
  travelBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  cleaned: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: '#DCFCE7', borderRadius: radius.lg, padding: spacing.lg },
  cleanedTitle: { fontSize: 16, fontWeight: '800', color: '#14532D' },
  cleanedBody: { fontSize: 14, color: '#166534', marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, height: 88, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  tileOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tileText: { fontSize: 13, fontWeight: '700', color: colors.text },
  // One fixed height, so nothing below jumps when you switch.
  panel: { minHeight: 258, borderRadius: 20 },
  panelCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 18, justifyContent: 'space-between', gap: spacing.md },
  panelTitle: { fontSize: 21, lineHeight: 26, fontWeight: '800', color: colors.text },
  mapFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 76, paddingHorizontal: spacing.lg, backgroundColor: colors.primaryDeep },
  mapFootTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  mapFootSub: { fontSize: 14, color: colors.primarySoft },
  go: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', backgroundColor: '#FEF3C7', color: '#7A4100', fontSize: 12, fontWeight: '700', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  textBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: '#F1F5F9', borderRadius: radius.md, padding: spacing.md },
  first: { backgroundColor: colors.primary, borderRadius: 24, padding: 20, paddingTop: 26, gap: spacing.md },
  corner: { width: 96, height: 78, borderLeftWidth: 11, borderBottomWidth: 11, borderColor: '#fff', borderBottomLeftRadius: 6, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  amberBtn: { minHeight: 54, marginTop: spacing.xs, borderRadius: radius.md, backgroundColor: colors.amber, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  amberText: { fontSize: 16, fontWeight: '700', color: '#1F1300' },
  example: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: spacing.lg },
  bleed: { marginHorizontal: -spacing.lg },
  rail: { gap: spacing.md, paddingHorizontal: spacing.lg },
  mini: { width: 150, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 20, overflow: 'hidden' },
  miniPhoto: { width: '100%', height: 88 },
  together: { backgroundColor: colors.primarySoft, borderRadius: 20, padding: spacing.lg, gap: 10 },
  togetherTitle: { fontSize: 17, fontWeight: '800', color: '#0B4F49' },
  togetherValue: { fontSize: 26, fontWeight: '900', color: '#0B4F49' },
  togetherLabel: { fontSize: 13, color: '#0B4F49' },
});
