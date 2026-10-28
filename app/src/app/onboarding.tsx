import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileForm } from '@/components/ProfileForm';
import { text } from '@/components/ui';
import { colors, spacing } from '@/lib/theme';

export default function Onboarding() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: spacing.sm }}>
          <Text style={text.h1}>Welcome to Kona 👋</Text>
          <Text style={text.muted}>
            Tell us a little about you so we can show cleanups nearby. Every hour you give is tracked on your profile.
          </Text>
        </View>
        <ProfileForm submitLabel="Let’s clean up" />
      </ScrollView>
    </SafeAreaView>
  );
}
