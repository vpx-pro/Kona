import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Image } from 'react-native';

import { supabase } from './supabase';

const BUCKET = 'kona-photos';

/** Opens the camera (or gallery) and returns a local URI, or null if cancelled. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is needed to take photos.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}

/** A camera photo Android held on to because it restarted the app while the camera was open. */
export async function pendingPhoto(): Promise<string | null> {
  const r = await ImagePicker.getPendingResultAsync().catch(() => null);
  return r && 'canceled' in r && !r.canceled ? (r.assets?.[0]?.uri ?? null) : null;
}

const MAX_SIDE = 1280;

/** Shrinks so the longest side is ≤1280px, saves as JPEG and uploads to <uid>/<folder>/. Returns the storage path. */
export async function uploadPhoto(localUri: string, folder: string): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) throw new Error('Sign in required');

  const { width, height } = await Image.getSize(localUri);
  const ctx = ImageManipulator.manipulate(localUri);
  if (Math.max(width, height) > MAX_SIDE) {
    ctx.resize(width >= height ? { width: MAX_SIDE, height: null } : { width: null, height: MAX_SIDE });
  }
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.6 });

  const bytes = await new File(saved.uri).arrayBuffer();
  const path = `${uid}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

/** Uploads a photo of a spot's current state and links it to the spot. */
export async function addSpotPhoto(spotId: string, localUri: string, here: { lat: number; lng: number } | null) {
  const path = await uploadPhoto(localUri, `spots/${spotId}`);
  const { error } = await supabase.rpc('add_spot_photo', {
    p_spot_id: spotId,
    p_storage_path: path,
    p_lat: here?.lat ?? null,
    p_lng: here?.lng ?? null,
  });
  if (error) throw error;
}

/** Removes every file under a folder, recursing into sub-folders (list() is one level only). */
export async function deletePhotoFolder(folder: string): Promise<void> {
  const { data: entries } = await supabase.storage.from(BUCKET).list(folder, { limit: 1000 });
  const files: string[] = [];
  for (const e of entries ?? []) {
    // Folders come back without an id.
    if (e.id) files.push(`${folder}/${e.name}`);
    else await deletePhotoFolder(`${folder}/${e.name}`);
  }
  if (files.length) await supabase.storage.from(BUCKET).remove(files);
}

export async function deleteMyPhotos(uid: string): Promise<void> {
  await deletePhotoFolder(uid);
}

// path -> signed URL; entries are dropped before the 1-hour URL expires.
const urlCache = new Map<string, string>();

/** Signed URL for a private photo, cached for most of its 1-hour lifetime. */
export function usePhotoUrl(path: string | null | undefined): string | null {
  const [fetched, setFetched] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!path || urlCache.has(path)) return;
    let alive = true;
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (!data) return;
        urlCache.set(path, data.signedUrl);
        setTimeout(() => urlCache.delete(path), 50 * 60 * 1000);
        if (alive) setFetched({ path, url: data.signedUrl });
      });
    return () => {
      alive = false;
    };
  }, [path]);

  if (!path) return null;
  return urlCache.get(path) ?? (fetched?.path === path ? fetched.url : null);
}
