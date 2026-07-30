import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS } from '../constants/colors';
import { ScreenHeader } from './ScreenHeader';

type Props = {
  title: string;
  children: ReactNode;
  onEdit?: () => void;
  onBack?: () => void;
  scroll?: boolean;           // false para telas com FlatList própria (ex: listas)
  contentStyle?: ViewStyle;
  footer?: ReactNode;         // ex: botão fixo no fundo (Guardar, Emitir Fatura)
};

// Todo ecrã com header + formulário passa a usar isto, em vez de
// remontar KeyboardAvoidingView/ScrollView/ScreenHeader manualmente.
export function ScreenLayout({ title, children, onEdit, onBack, scroll = true, contentStyle, footer }: Props) {
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScreenHeader title={title} onEdit={onEdit} onBack={onBack} />

      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.noScroll, contentStyle]}>{children}</View>
      )}

      {footer && <View style={styles.footer}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 4, paddingBottom: 40, gap: 6 },
  noScroll: { flex: 1 },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: COLORS.surface,
  },
});