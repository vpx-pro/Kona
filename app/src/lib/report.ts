import { Alert } from 'react-native';

import { errorMessage, supabase } from './supabase';

const REASONS = ['Not a real place / spam', 'Inappropriate photo or text', 'Unsafe location', 'Duplicate'];

/** Asks for a reason and files a report. 3 reports hide the content until reviewed. */
export function reportContent(targetType: 'spot' | 'event', targetId: string, onDone?: () => void) {
  Alert.alert('Report this ' + targetType, 'What’s wrong with it?', [
    ...REASONS.map((reason) => ({
      text: reason,
      onPress: async () => {
        const { error } = await supabase.rpc('report_content', { p_target_type: targetType, p_target_id: targetId, p_reason: reason });
        if (error) return Alert.alert('Could not report', errorMessage(error));
        Alert.alert('Thanks for reporting', 'Our team will review it. Content reported by several people is hidden automatically.');
        onDone?.();
      },
    })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}
