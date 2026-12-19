import { Alert } from 'react-native';

import { errorMessage, supabase } from './supabase';

// Android alerts show three buttons at most, so keep this list to three; tapping outside cancels.
const REASONS = ['Spam or not a real place', 'Inappropriate photo or text', 'Unsafe or duplicate'];

/** Asks for a reason and files a report. 3 reports hide the content until reviewed. */
export function reportContent(targetType: 'spot' | 'event', targetId: string, onDone?: () => void) {
  const what = targetType === 'event' ? 'cleanup' : 'spot';
  Alert.alert(
    `Report this ${what}`,
    'What’s wrong with it? Tap outside to cancel.',
    REASONS.map((reason) => ({
      text: reason,
      onPress: async () => {
        const { error } = await supabase.rpc('report_content', { p_target_type: targetType, p_target_id: targetId, p_reason: reason });
        if (error) return Alert.alert('Could not report', errorMessage(error));
        Alert.alert('Thanks for reporting', 'Our team will review it. Content reported by several people is hidden automatically.');
        onDone?.();
      },
    })),
    { cancelable: true },
  );
}

/** Confirms, then hides everything this person posts from the current user. */
export function blockUser(userId: string, name: string | null | undefined, onDone?: () => void) {
  const who = name?.trim() || 'this person';
  Alert.alert(
    `Block ${who}?`,
    'You won’t see their spots or the cleanups they organise. They won’t be told. You can unblock them from the Me tab.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('block_user', { p_user_id: userId });
          if (error) return Alert.alert('Could not block', errorMessage(error));
          onDone?.();
        },
      },
    ],
    { cancelable: true },
  );
}

/** The flag button on someone else's spot or cleanup: report the content, or block its author. */
export function reportOrBlock(opts: {
  targetType: 'spot' | 'event';
  targetId: string;
  authorId: string;
  authorName?: string | null;
  onBlocked?: () => void;
}) {
  const what = opts.targetType === 'event' ? 'cleanup' : 'spot';
  const who = opts.authorName?.trim() || 'this person';
  Alert.alert(
    'Report or block',
    `Report this ${what} to our team, or block ${who} so you no longer see what they post.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: `Block ${who}`, style: 'destructive', onPress: () => blockUser(opts.authorId, opts.authorName, opts.onBlocked) },
      { text: `Report ${what}`, onPress: () => reportContent(opts.targetType, opts.targetId) },
    ],
    { cancelable: true },
  );
}
