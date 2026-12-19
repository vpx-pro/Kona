import * as Notifications from 'expo-notifications';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { AreaProvider } from '@/lib/area';
import { AuthProvider, useAuth } from '@/lib/auth';
import { setupReminders, syncReminders } from '@/lib/reminders';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();
setupReminders();

function RootStack() {
  const { session, profile, loading, profileFailed, refreshProfile } = useAuth();

  const uid = session?.user.id;
  const onboardedNow = !!profile?.onboarded;
  const lastTap = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  useEffect(() => {
    if (uid) syncReminders(uid);
  }, [uid]);

  // Tapping a reminder opens that cleanup.
  useEffect(() => {
    const eventId = lastTap?.notification.request.content.data?.eventId;
    if (typeof eventId === 'string' && uid && onboardedNow) router.push(`/event/${eventId}`);
  }, [lastTap, uid, onboardedNow]);

  if (loading) return null;

  if (session && !profile && profileFailed) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 16, padding: 24, backgroundColor: colors.bg }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>No internet right now</Text>
        <Text style={{ fontSize: 15, color: colors.muted }}>You’re still signed in. Kona will open once you’re connected.</Text>
        <Button title="Try again" icon="refresh" onPress={refreshProfile} />
      </View>
    );
  }

  const signedIn = !!session;
  const onboarded = !!profile?.onboarded;

  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerBackButtonDisplayMode: 'minimal', // arrow only, never the previous route's name
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="spot/new" options={{ headerShown: false }} />
        <Stack.Screen name="spot/spotted" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="spot/[id]" options={{ title: 'Spot' }} />
        <Stack.Screen name="event/new" options={{ title: 'Organize a cleanup' }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Cleanup' }} />
        <Stack.Screen name="profile/edit" options={{ title: 'Edit profile' }} />
        <Stack.Screen name="admin" options={{ title: 'Admin' }} />
        <Stack.Screen name="groups" options={{ title: 'Volunteer groups' }} />
        <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
        <Stack.Screen name="join/[code]" options={{ title: 'Join a group' }} />
        <Stack.Screen name="blocked" options={{ title: 'Blocked users' }} />
      </Stack.Protected>
    </Stack>
  );
}

/** Shown instead of a white screen if a screen crashes. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>Something went wrong</Text>
      <Text style={{ color: colors.muted }}>{error.message}</Text>
      <Button title="Try again" onPress={retry} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <AreaProvider>
          <RootStack />
        </AreaProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
