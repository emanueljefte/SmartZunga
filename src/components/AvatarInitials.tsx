import { theme } from '@/src/constants/theme';
import { Image, StyleSheet, Text, View } from 'react-native';

type Props = { name: string; photoUri?: string | null; size?: number };

export function AvatarInitials({ name, photoUri, size = 40 }: Props) {
  if (photoUri) {
    return <Image source={{ uri: photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  const initials = name.trim().split(' ').slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.text, { fontSize: size * 0.4 }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { backgroundColor: theme.colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' },
  text: { color: theme.colors.primary, fontWeight: '700' },
});