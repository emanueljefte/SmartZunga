import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { registerAccount } from '@/src/repositories/auth.repository';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const canSubmit = email.trim().length > 3 && password.length >= 6;

  async function handleRegister() {
    if (!canSubmit || saving) return;
    setSaving(true);
    try {
      await registerAccount(email.trim(), password);
      router.replace('/(tabs)/mais/conta');
    } catch {
      Alert.alert('Erro', 'Não foi possível criar a conta.');
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title='Criar Conta' />
      <Text style={styles.subtitle}>Para guardar backup dos teus dados online</Text>

      <KeyboardAvoidingView
  style={{ flex: 1 }}
  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
  keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
>
  <ScrollView
    contentContainerStyle={styles.content}
    keyboardShouldPersistTaps="handled"
    keyboardDismissMode="on-drag"
    >
      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="teu@email.com"
        placeholderTextColor="#8A8A8A"
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Palavra-passe</Text>
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="Mínimo 6 caracteres"
        placeholderTextColor="#8A8A8A"
        secureTextEntry
      />

      <Pressable style={[styles.btn, !canSubmit && styles.btnDisabled]} onPress={handleRegister} disabled={!canSubmit || saving}>
        <Text style={styles.btnText}>{saving ? 'A criar...' : 'Criar conta'}</Text>
      </Pressable>
      </ScrollView>
</KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20, gap: 6 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  subtitle: { color: '#8A8A8A', fontSize: 14, marginBottom: 10 },
  label: { color: '#8A8A8A', fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
  btn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  btnDisabled: { backgroundColor: COLORS.surface },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
    content: {
    padding: 20,
    paddingTop: 4,     
    paddingBottom: 40,
    gap: 6,
  },
});