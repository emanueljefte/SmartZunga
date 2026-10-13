import { DismissKeyboardView } from '@/src/components/DismissKeyboardView';
import { theme } from '@/src/constants/theme';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { formatAngolaPhone, isValidAngolaPhone } from '@/src/utils/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Phone, Truck, User } from 'lucide-react-native';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const customerRepo = new CustomerRepository(db);

export default function NovoClienteFornecedor() {
  const insets = useSafeAreaInsets();
  const { type: initialType } = useLocalSearchParams<{ type?: 'cliente' | 'fornecedor' }>();
  const [type, setType] = useState<'cliente' | 'fornecedor'>(initialType ?? 'cliente');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  // Regra de validação: nome deve ter pelo menos 2 caracteres alfabéticos
  const isNameValid = name.trim().length >= 2;
  const phoneError = phone.length > 0 && !isValidAngolaPhone(phone);
  const canSave = isNameValid && (phone.length === 0 || isValidAngolaPhone(phone));

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);

    try {
      await customerRepo.create({
        type,
        name: name.trim(),
        phone: phone.length > 0 ? phone.replace(/\D/g, '') : undefined,
      });
      router.back();
    } catch {
      Alert.alert('Erro', 'Não foi possível guardar o contacto.');
      setSaving(false);
    }
  }

  // Sanitiza a entrada em tempo real, eliminando dígitos e caracteres especiais
  function handleNameChange(text: string) {
    const lettersOnly = text.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'\s]/g, '');
    setName(lettersOnly);
  }

  function handlePhoneChange(text: string) {
    setPhone(formatAngolaPhone(text));
  }

  return (
    <DismissKeyboardView>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* 1. Header do Ecrã ajustado com Safe Area Insets */}
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top, 16) },
          ]}
        >
          <Pressable style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ArrowLeft size={22} color={theme.colors.onBackground} />
          </Pressable>
          <Text style={styles.headerTitle}>Novo Contacto</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 100 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 2. Selector de Tipo (Cliente / Fornecedor) */}
          <Text style={styles.label}>Tipo de Contacto</Text>
          <View style={styles.typeRow}>
            <Pressable
              style={[styles.typeChip, type === 'cliente' && styles.typeChipActiveCliente]}
              onPress={() => setType('cliente')}
            >
              <User
                size={18}
                color={type === 'cliente' ? theme.colors.onPrimary : theme.colors.onSurfaceVariant}
              />
              <Text style={[styles.typeChipText, type === 'cliente' && styles.typeChipTextActive]}>
                Cliente
              </Text>
            </Pressable>

            <Pressable
              style={[styles.typeChip, type === 'fornecedor' && styles.typeChipActiveFornecedor]}
              onPress={() => setType('fornecedor')}
            >
              <Truck
                size={18}
                color={type === 'fornecedor' ? theme.colors.onPrimary : theme.colors.onSurfaceVariant}
              />
              <Text style={[styles.typeChipText, type === 'fornecedor' && styles.typeChipTextActive]}>
                Fornecedor
              </Text>
            </Pressable>
          </View>

          {/* 3. Input de Nome (Sem Números ou Símbolos) */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Nome Completo <Text style={styles.required}>*</Text></Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Ex: João Manuel"
                placeholderTextColor={theme.colors.outline}
                value={name}
                onChangeText={handleNameChange}
                autoFocus
              />
            </View>
          </View>

          {/* 4. Input de Telefone */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Telefone (opcional)</Text>
            <View style={[styles.inputWrapper, phoneError && styles.inputError]}>
              <Phone
                size={18}
                color={phoneError ? theme.colors.error : theme.colors.outline}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, styles.inputWithIcon]}
                placeholder="9XX XXX XXX"
                placeholderTextColor={theme.colors.outline}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={handlePhoneChange}
                maxLength={11}
              />
            </View>
            {phoneError && (
              <Text style={styles.errorText}>Número deve ter 9 dígitos e começar com 9</Text>
            )}
          </View>
        </ScrollView>

        {/* 5. Botão de Guardar Fixo */}
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, theme.spacing.stackMd) },
          ]}
        >
          <Pressable
            style={[styles.saveBtn, (!canSave || saving) && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={!canSave || saving}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'A guardar...' : 'Guardar Contacto'}
            </Text>
            {canSave && !saving && <Check size={20} color={theme.colors.onPrimary} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </DismissKeyboardView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackMd,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  content: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  label: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackSm,
  },
  required: {
    color: theme.colors.error,
  },
  typeRow: {
    flexDirection: 'row',
    gap: theme.spacing.stackSm,
    marginBottom: theme.spacing.stackLg,
  },
  typeChip: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  typeChipActiveCliente: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  typeChipActiveFornecedor: {
    backgroundColor: theme.colors.tertiary,
    borderColor: theme.colors.tertiary,
  },
  typeChipText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
  },
  typeChipTextActive: {
    color: theme.colors.onPrimary,
  },
  inputGroup: {
    marginBottom: theme.spacing.stackLg,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceContainer,
    borderRadius: theme.rounded.default,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  inputIcon: {
    marginLeft: theme.spacing.stackMd,
  },
  input: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    paddingHorizontal: theme.spacing.stackMd,
    height: 52,
  },
  inputWithIcon: {
    paddingLeft: theme.spacing.stackSm,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surfaceContainerLowest,
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackMd,
    borderTopWidth: 1,
    borderTopColor: theme.colors.outlineVariant,
  },
  saveBtn: {
    height: 56,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.rounded.full,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  saveBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  saveBtnText: {
    ...theme.typography.mobileAction,
    color: theme.colors.onPrimary,
  },
  inputError: {
    borderWidth: 1,
    borderColor: theme.colors.error,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: 4,
  },
});