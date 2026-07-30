import { COLORS } from '@/src/constants/colors';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';

type Props = {
  visible: boolean;
  message: string;
  onUndo: () => void;
  onExpire: () => void;
};

export function UndoToast({ visible, message, onUndo, onExpire }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => onExpire());
    }, 5000);

    return () => clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.toast, { opacity }]}>
      <Text style={styles.message} numberOfLines={1}>{message}</Text>
      <Pressable onPress={onUndo}>
        <Text style={styles.undoText}>Desfazer</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    bottom: 90,
    left: 20,
    right: 20,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 6,
  },
  message: { color: '#FFFFFF', fontSize: 13, flex: 1, marginRight: 12 },
  undoText: { color: COLORS.accent, fontSize: 13, fontWeight: '700' },
});