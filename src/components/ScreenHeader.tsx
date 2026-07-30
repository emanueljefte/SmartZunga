import { router } from 'expo-router';
import { ChevronLeft, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/colors';

type Props = {
  title: string;
  onEdit?: () => void;
  onBack?: () => void;
};

export function ScreenHeader({ title, onEdit, onBack }: Props) {
  return (
    <View style={styles.container}>
      <Pressable style={styles.iconBtn} onPress={onBack ?? (() => router.back())} hitSlop={12}>
        <ChevronLeft color="#FFFFFF" size={24} />
      </Pressable>

      <Text style={styles.title} numberOfLines={1}>{title}</Text>

      {onEdit ? (
        <Pressable style={styles.iconBtn} onPress={onEdit} hitSlop={12}>
          <Pencil color={COLORS.primary} size={20} />
        </Pressable>
      ) : (
        <View style={styles.iconBtn} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 36,
    paddingBottom: 12,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});