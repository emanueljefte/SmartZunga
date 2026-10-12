import { theme } from '@/src/constants/theme';
import { useEffect, useRef } from 'react';
import { Animated, ViewStyle } from 'react-native';

export function Skeleton({ width, height, borderRadius = 8, style }: { width: number | string; height: number; borderRadius?: number; style?: ViewStyle }) {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View
      style={[{ width: width as any, height, borderRadius, backgroundColor: theme.colors.surfaceContainerHigh, opacity }, style]}
    />
  );
}