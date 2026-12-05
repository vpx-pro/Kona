import type { Session } from '@supabase/supabase-js';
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
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  session: null,
  profile: null,
  isAdmin: false,
  loading: true,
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string | undefined) => {
    if (!uid) return setProfile(null);
    // Own profile comes via RPC because the phone column isn't readable directly.
    const { data } = await supabase.rpc('get_my_profile');
    setProfile((data as Profile | null)?.id ? (data as Profile) : null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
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
    <AuthContext.Provider value={{ session, profile, isAdmin: !!profile?.roles?.includes('admin'), loading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
