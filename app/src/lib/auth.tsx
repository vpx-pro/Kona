import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { parseJoinCode, savePendingCode } from './groups';
import { supabase } from './supabase';
import type { Profile } from './types';

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  /** Superadmin: sees every spot and cleanup across cities. */
  isAdmin: boolean;
  loading: boolean;
  /** Signed in, but the profile couldn't be loaded and none is remembered on this phone. */
  profileFailed: boolean;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  isAdmin: false,
  loading: true,
  profileFailed: false,
  refreshProfile: async () => {},
});

// kona://auth in installed builds, exp://<host>/--/auth when running in Expo Go.
export const AUTH_REDIRECT = Linking.createURL('auth');

WebBrowser.maybeCompleteAuthSession();

/** True once the Google provider is switched on in Supabase Auth. */
export async function isGoogleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_KEY! },
    });
    const json = await res.json();
    return !!json?.external?.google;
  } catch {
    return false;
  }
}

/** Google sign-in through the system browser (works in Expo Go and in store builds). */
export async function signInWithGoogle(): Promise<void> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
  if (result.type === 'success') await handleAuthLink(result.url);
}

/** Handles the sign-in link from the email (kona://auth?code=...) and group invites (kona://join/CODE). */
async function handleAuthLink(url: string | null) {
  if (!url) return;
  // A group invite opened before sign-in/onboarding is kept until the profile form can use it.
  const groupCode = parseJoinCode(url);
  if (groupCode) await savePendingCode(groupCode);
  const { queryParams } = Linking.parse(url);
  const code = queryParams?.code;
  if (typeof code === 'string') await supabase.auth.exchangeCodeForSession(code);
}

// Where supabase-js keeps the session, and our copy of the profile. Read directly at start
// so a signed-in person gets in without waiting for (or having) a connection.
const SESSION_KEY = `sb-${new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]}-auth-token`;
const PROFILE_KEY = 'kona.profile.v1';

async function remembered<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileFailed, setProfileFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setProfile(null);
      AsyncStorage.removeItem(PROFILE_KEY).catch(() => {});
      return;
    }
    // Own profile comes via RPC because the phone column isn't readable directly.
    const { data, error } = await supabase.rpc('get_my_profile');
    setProfileFailed(!!error);
    if (error) return; // no connection: keep what we have rather than sending them to onboarding
    const next = (data as Profile | null)?.id ? (data as Profile) : null;
    setProfile(next);
    if (next) AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      const [savedSession, savedProfile] = await Promise.all([remembered<Session>(SESSION_KEY), remembered<Profile>(PROFILE_KEY)]);
      if (savedSession?.user && savedProfile?.id === savedSession.user.id) {
        setSession(savedSession);
        setProfile(savedProfile);
        setLoading(false);
      }
      const { data, error } = await supabase.auth.getSession();
      if (data.session) {
        setSession(data.session);
        await loadProfile(data.session.user.id);
      } else if (error && isAuthRetryableFetchError(error) && savedSession?.user) {
        // Couldn't reach the server to renew the sign-in. Still signed in; it renews by itself later.
        setSession(savedSession);
        setProfileFailed(savedProfile?.id !== savedSession.user.id);
      } else {
        setSession(null);
        await loadProfile(undefined);
      }
      setLoading(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // Handled above, where "signed out" and "no connection" can be told apart.
      if (event === 'INITIAL_SESSION') return;
      setSession(s);
      loadProfile(s?.user.id);
    });

    Linking.getInitialURL().then(handleAuthLink);
    const linkSub = Linking.addEventListener('url', ({ url }) => handleAuthLink(url));

    return () => {
      sub.subscription.unsubscribe();
      linkSub.remove();
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id]);

  return (
    <AuthContext.Provider value={{ session, profile, isAdmin: !!profile?.roles?.includes('admin'), loading, profileFailed, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
