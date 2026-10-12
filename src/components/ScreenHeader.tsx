import { theme } from '@/src/constants/theme';
import { router } from 'expo-router';
import { ArrowLeft, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  title: string;
  onEdit?: () => void;
  onBack?: () => void;
  showBack?: boolean; // Controla explicitamente a exibição do botão de voltar
};

export function ScreenHeader({
  title,
  onEdit,
  onBack,
  showBack = true,
}: Props) {
  return (
    <View style={styles.container}>
      {/* Lado Esquerdo: Botão de Voltar ou Espaçador */}
      {showBack ? (
        <Pressable
          style={styles.iconBtn}
          onPress={onBack ?? (() => router.back())}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>
      ) : (
        <View style={styles.placeholder} />
      )}

      {/* Título Centralizado */}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>

      {/* Lado Direito: Botão de Editar ou Espaçador para manter a simetria */}
      {onEdit ? (
        <Pressable style={styles.iconBtn} onPress={onEdit} hitSlop={12}>
          <Pencil size={20} color={theme.colors.primaryFixedDim} />
        </Pressable>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.marginMobile,
    paddingTop: theme.spacing.stackLg,
    paddingBottom: theme.spacing.stackMd,
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.surfaceContainer,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    width: 40,
    height: 40,
  },
  title: {
    flex: 1,
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginHorizontal: theme.spacing.stackSm,
  },
});