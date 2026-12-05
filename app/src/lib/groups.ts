import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Share } from 'react-native';

import { supabase } from './supabase';
import { PLAY_STORE_URL } from './theme';
import type { Group, GroupRow } from './types';

const PENDING_KEY = 'kona.pendingGroupCode';

/** Web page that shows the code and opens the app (kona://join/CODE). WhatsApp-clickable. */
export const JOIN_PAGE_URL = 'https://vpx-pro.github.io/Kona/join.html';

/** Join codes are 4–12 upper-case letters/digits. */
export const normalizeCode = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);

/** kona://join/CODE, exp://host/--/join/CODE or https://…/join.html?code=CODE → CODE */
export function parseJoinCode(url: string | null): string | null {
  if (!url) return null;
  const { path, queryParams } = Linking.parse(url);
  const fromQuery = queryParams?.code;
  if (typeof fromQuery === 'string' && path?.includes('join') && fromQuery) return normalizeCode(fromQuery);
  const m = path?.match(/(?:^|\/)join\/([A-Za-z0-9-]+)/);
  return m ? normalizeCode(m[1]) : null;
}

/** An invite opened before sign-in or onboarding is kept until the profile form can use it. */
export async function savePendingCode(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, code);
  } catch {
    // Storage unavailable: the person can still type the code.
  }
}

export async function takePendingCode(): Promise<string | null> {
  try {
    const code = await AsyncStorage.getItem(PENDING_KEY);
    if (code) await AsyncStorage.removeItem(PENDING_KEY);
    return code;
  } catch {
    return null;
  }
}

export async function joinGroup(code: string): Promise<GroupRow> {
  const { data, error } = await supabase.rpc('join_group', { p_code: normalizeCode(code) });
  if (error) throw error;
  return data as GroupRow;
}

export async function leaveGroup(): Promise<void> {
  const { error } = await supabase.rpc('leave_group');
  if (error) throw error;
}

/** The group with this id (with member count), or null. Refetches when the id changes. */
export function useGroup(groupId: string | null | undefined): Group | null {
  const [fetched, setFetched] = useState<{ id: string; group: Group | null } | null>(null);
  useEffect(() => {
    if (!groupId) return;
    let live = true;
    supabase
      .from('groups_view')
      .select('*')
      .eq('id', groupId)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setFetched({ id: groupId, group: (data as Group | null) ?? null });
      });
    return () => {
      live = false;
    };
  }, [groupId]);
  // Derived, so a cleared or changed id never shows a stale group.
  return groupId && fetched?.id === groupId ? fetched.group : null;
}

export function inviteMessage(group: Pick<GroupRow, 'name' | 'city' | 'join_code'>): string {
  return (
    `Join ${group.name} on Kona 🌊\n\n` +
    `We track our ${group.city} cleanups and every volunteer's hours in the Kona app.\n\n` +
    `1. Install Kona: ${PLAY_STORE_URL}\n` +
    `2. Sign in and enter the group code ${group.join_code} on your profile\n\n` +
    `Or tap: ${JOIN_PAGE_URL}?code=${group.join_code}\n\n#LeaveCleaner #HarKonaSaaf`
  );
}

export const shareInvite = (group: Pick<GroupRow, 'name' | 'city' | 'join_code'>) =>
  Share.share({ message: inviteMessage(group) });
