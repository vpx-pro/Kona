import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';
import type { KonaEvent } from './types';

const CHANNEL = 'cleanup-reminders';

type ReminderEvent = Pick<KonaEvent, 'id' | 'title' | 'starts_at' | 'meeting_point' | 'spot_title' | 'status'>;

/** Call once at startup: show reminders even while the app is open. */
export function setupReminders() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Cleanup reminders',
      importance: Notifications.AndroidImportance.HIGH,
    }).catch(() => {});
  }
}

async function canNotify(ask: boolean): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || !current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function cancelFor(eventIds: Set<string> | null) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => {
        const id = n.content.data?.eventId;
        return typeof id === 'string' && (eventIds === null || eventIds.has(id));
      })
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

async function scheduleFor(ev: ReminderEvent) {
  const start = new Date(ev.starts_at);
  const now = Date.now();
  const where = ev.meeting_point ? `Meet: ${ev.meeting_point}` : ev.spot_title;

  // 7 pm the evening before (only if that's still ahead and at least 3 h before the start).
  const eveningBefore = new Date(start);
  eveningBefore.setDate(eveningBefore.getDate() - 1);
  eveningBefore.setHours(19, 0, 0, 0);

  const reminders = [
    { at: eveningBefore, title: `Tomorrow: ${ev.title}`, body: `${start.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · ${where}. Gloves, water, closed shoes 🧤` },
    { at: new Date(start.getTime() - 60 * 60 * 1000), title: `In 1 hour: ${ev.title}`, body: `${where}. Check in from the cleanup area when you arrive.` },
  ].filter((r) => r.at.getTime() > now && start.getTime() - r.at.getTime() >= 55 * 60 * 1000);

  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body, data: { eventId: ev.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
    });
  }
}

/** After joining or creating a cleanup: ask permission if needed and schedule its reminders. */
export async function remindMe(ev: ReminderEvent) {
  try {
    if (!(await canNotify(true))) return;
    await cancelFor(new Set([ev.id]));
    await scheduleFor(ev);
  } catch {
    // Reminders are best-effort; never block joining.
  }
}

export async function forgetReminders(eventId: string) {
  await cancelFor(new Set([eventId])).catch(() => {});
}

/**
 * Re-schedules reminders for every upcoming cleanup the user is in. Drops ones for
 * cleanups that were cancelled or rescheduled while the app was closed.
 */
export async function syncReminders(userId: string) {
  try {
    if (!(await canNotify(false))) return;
    const { data: parts } = await supabase.from('event_participants').select('event_id').eq('user_id', userId).is('checked_in_at', null);
    const ids = (parts ?? []).map((p) => p.event_id);
    const { data } = ids.length
      ? await supabase.from('events_view').select('id,title,starts_at,meeting_point,spot_title,status').in('id', ids).gt('starts_at', new Date().toISOString())
      : { data: [] };
    await cancelFor(null);
    for (const ev of (data as ReminderEvent[]) ?? []) {
      if (ev.status === 'scheduled') await scheduleFor(ev);
    }
  } catch {
    // best-effort
  }
}
