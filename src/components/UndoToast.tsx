import { theme } from '@/src/constants/theme';
import { RotateCcw } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';

type Props = {
  visible: boolean;
  message: string;
  onUndo: () => void;
  onExpire: () => void;
  duration?: number;
  style?: ViewStyle;
};

export function UndoToast({
  visible,
  message,
  onUndo,
  onExpire,
  duration = 5000,
  style,
}: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (!visible) return;

    // Entra deslizando suavemente e aparecendo
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      hideAndExpire();
    }, duration);

    return () => clearTimeout(timer);
  }, [visible]);

  function hideAndExpire() {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 10,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => onExpire());
  }

  function handleUndoPress() {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 10,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => onUndo());
  }

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.toast,
        {
          opacity,
          transform: [{ translateY }],
        },
        style,
      ]}
    >
      <Text style={styles.message} numberOfLines={1}>
        {message}
      </Text>

      <Pressable
        style={styles.undoBtn}
        onPress={handleUndoPress}
        hitSlop={12}
      >
        <RotateCcw size={16} color={theme.colors.primaryFixedDim} />
        <Text style={styles.undoText}>Desfazer</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 24,
    left: theme.spacing.marginMobile,
    right: theme.spacing.marginMobile,
    height: 52, // Fat-Finger friendly
    backgroundColor: theme.colors.surfaceContainerHigh,
    borderRadius: theme.rounded.full,
    paddingHorizontal: theme.spacing.stackLg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    zIndex: 9999,
  },
  message: {
    flex: 1,
    ...theme.typography.bodyMd,
    color: theme.colors.onBackground,
    fontSize: 14,
    marginRight: theme.spacing.stackMd,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.full,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  undoText: {
    ...theme.typography.labelBold,
    color: theme.colors.primaryFixedDim,
    fontSize: 13,
  },
});