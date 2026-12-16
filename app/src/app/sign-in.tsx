import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, text } from '@/components/ui';
import { AUTH_REDIRECT, isGoogleEnabled, signInWithGoogle } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';
import { colors, PRIVACY_URL, spacing, TERMS_URL } from '@/lib/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    isGoogleEnabled().then(setGoogle);
  }, []);

  async function continueWithGoogle() {
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      Alert.alert('Google sign-in failed', errorMessage(e));
    } finally {
      setGoogleBusy(false);
    }
  }

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  async function sendCode() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: AUTH_REDIRECT, shouldCreateUser: true },
    });
    setBusy(false);
    if (error) return Alert.alert('Could not send code', errorMessage(error));
    setSent(true);
  }

  async function verify() {
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) Alert.alert('That code didn’t work', errorMessage(error));
    // On success the auth listener swaps the screen.
  }

  // For accounts given a password in Supabase (the Google Play review account). Never creates an account.
  async function passwordSignIn() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (error) Alert.alert('Could not sign in', errorMessage(error));
    // On success the auth listener swaps the screen.
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Text style={styles.logo}>Kona</Text>
            <Text style={styles.tagline}>Leave every corner cleaner.</Text>
            <Text style={styles.tags}>#LeaveCleaner · #HarKonaSaaf</Text>
          </View>

          <View style={{ gap: spacing.lg }}>
            <Text style={text.muted}>
              Spot dirty areas, join cleanups near you, and track the hours you give back.
            </Text>
            {google && !sent && (
              <>
                <Pressable style={styles.google} onPress={continueWithGoogle} disabled={googleBusy} accessibilityRole="button">
                  <Ionicons name="logo-google" size={20} color={colors.text} />
                  <Text style={styles.googleText}>{googleBusy ? 'Opening Google…' : 'Continue with Google'}</Text>
                </Pressable>
                <View style={styles.orRow}>
                  <View style={styles.line} />
                  <Text style={styles.or}>or use email</Text>
                  <View style={styles.line} />
                </View>
              </>
            )}
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              editable={!sent}
            />
            {!sent ? (
              <>
                {usePassword ? (
                  <>
                    <Field
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="current-password"
                    />
                    <Button title="Sign in" onPress={passwordSignIn} loading={busy} disabled={!validEmail || !password} />
                  </>
                ) : (
                  <Button title="Send sign-in code" onPress={sendCode} loading={busy} disabled={!validEmail} />
                )}
                <Text style={styles.legal}>
                  By continuing you agree to Kona’s{' '}
                  <Text style={styles.link} onPress={() => Linking.openURL(TERMS_URL)}>Terms</Text> and{' '}
                  <Text style={styles.link} onPress={() => Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>. Cleanups happen
                  outdoors — take care near water, traffic and sharp waste.
                </Text>
                <Button
                  title={usePassword ? 'Use an emailed code instead' : 'Sign in with password'}
                  variant="ghost"
                  disabled={busy}
                  onPress={() => {
                    setUsePassword(!usePassword);
                    setPassword('');
                  }}
                />
              </>
            ) : (
              <>
                <Text style={text.muted}>
                  We emailed a code to {email.trim()}. Enter it below, or tap the link in the email on this phone.
                </Text>
                <Field
                  label="Code"
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                  placeholder="123456"
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  maxLength={8}
                />
                <Button title="Sign in" onPress={verify} loading={busy} disabled={code.length < 6} />
                <Button
                  title="Use a different email"
                  variant="ghost"
                  onPress={() => {
                    setSent(false);
                    setCode('');
                  }}
                />
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: spacing.xl, justifyContent: 'center', gap: spacing.xxl },
  hero: { gap: spacing.xs },
  logo: { fontSize: 48, fontWeight: '900', color: colors.primary, letterSpacing: -1 },
  tagline: { fontSize: 20, fontWeight: '700', color: colors.text },
  tags: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  google: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  googleText: { fontSize: 16, fontWeight: '700', color: colors.text },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  or: { fontSize: 13, color: colors.muted },
  legal: { fontSize: 12, color: colors.muted, lineHeight: 18, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '600' },
});
