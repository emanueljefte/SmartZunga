import { theme } from '@/src/constants/theme';
import { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from './ScreenHeader';

type Props = {
  title: string;
  children: ReactNode;
  onEdit?: () => void;
  onBack?: () => void;
  showBack?: boolean;
  scroll?: boolean; // false para telas com FlatList própria (ex: listas)
  contentStyle?: ViewStyle;
  footer?: ReactNode; // ex: botão fixo no fundo (Guardar, Emitir Fatura)
};

export function ScreenLayout({
  title,
  children,
  onEdit,
  onBack,
  showBack = true,
  scroll = true,
  contentStyle,
  footer,
}: Props) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        {/* Header do Ecrã */}
        <ScreenHeader
          title={title}
          onEdit={onEdit}
          onBack={onBack}
          showBack={showBack}
        />

        {/* Conteúdo com Scroll condicional */}
        {scroll ? (
          <ScrollView
            style={styles.flexOne}
            contentContainerStyle={[styles.scrollContent, contentStyle]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flexOne, styles.noScrollContent, contentStyle]}>
            {children}
          </View>
        )}

        {/* Rodapé Fixo (Ações/Botões do fundo) */}
        {footer && <View style={styles.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackLg + 20,
  },
  noScrollContent: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
  },
  footer: {
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackMd,
    paddingBottom: Platform.OS === 'ios' ? theme.spacing.stackLg : theme.spacing.stackMd,
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.surfaceContainer,
  },
});