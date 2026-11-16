import { router } from 'expo-router';
import { ScrollView } from 'react-native';

import { ProfileForm } from '@/components/ProfileForm';
import { spacing } from '@/lib/theme';

export default function EditProfile() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
      <ProfileForm submitLabel="Save" onDone={() => router.back()} />
    </ScrollView>
  );
}
