import theme from '@/src/constants/theme';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react-native';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

export type AlertType = 'info' | 'success' | 'warning' | 'danger';

export type AlertConfig = {
  visible: boolean;
  title: string;
  message: string;
  type?: AlertType;
  showCancel?: boolean;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
};

export interface AppAlertProps {
  visible: boolean;
  type?: AlertType;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  showCancel?: boolean;
}

const typeConfigs = {
  info: {
    icon: Info,
    color: theme.colors.primary,
    bgColor: theme.colors.surfaceContainerHigh,
  },
  success: {
    icon: CheckCircle2,
    color: theme.colors.secondary,
    bgColor: theme.colors.surfaceContainerHigh,
  },
  warning: {
    icon: AlertTriangle,
    color: theme.colors.tertiary,
    bgColor: theme.colors.surfaceContainerHigh,
  },
  danger: {
    icon: XCircle,
    color: theme.colors.error,
    bgColor: theme.colors.errorContainer,
  },
};

export function AppAlertModal({
  visible,
  type = 'info',
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  onConfirm,
  onCancel,
  showCancel = true,
}: AppAlertProps) {
  const config = typeConfigs[type];
  const IconComponent = config.icon;

  if (!visible) return null;

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.dialogContainer}>
          {/* Botão X para fechar estritamente o modal */}
          <Pressable style={styles.closeIconBtn} onPress={onCancel} hitSlop={12}>
            <X size={20} color={theme.colors.onSurfaceVariant} />
          </Pressable>

          {/* Restante do conteúdo... */}
          <View style={[styles.iconWrapper, { backgroundColor: config.bgColor }]}>
            <IconComponent size={28} color={config.color} />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.actionRow}>
            {showCancel && (
              <Pressable
                style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
                onPress={onCancel} // Apenas fecha o modal
              >
                <Text style={styles.cancelText}>{cancelText}</Text>
              </Pressable>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.confirmButton,
                type === 'danger' && styles.dangerButton,
                pressed && styles.pressed,
                !showCancel && { flex: 1 },
              ]}
              onPress={onConfirm} // Executa a ação principal (Editar ou Confirmar Eliminação)
            >
              <Text style={[styles.confirmText, type === 'danger' && styles.dangerText]}>
                {confirmText}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: theme.colors.background,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    position: 'relative',
  },
  closeIconBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    padding: 4,
  },
  iconWrapper: {
    width: 56,
    height: 56,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackMd,
  },
  title: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    textAlign: 'center',
    marginBottom: theme.spacing.stackSm,
  },
  message: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  actionRow: {
    flexDirection: 'row',
    gap: theme.spacing.stackSm,
    width: '100%',
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
  },
  confirmButton: {
    flex: 1,
    height: 48,
    borderRadius: theme.rounded.default,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimary,
  },
  dangerButton: {
    backgroundColor: theme.colors.error,
  },
  dangerText: {
    color: theme.colors.onError ?? '#FFFFFF',
  },
  pressed: {
    opacity: 0.8,
  },
});