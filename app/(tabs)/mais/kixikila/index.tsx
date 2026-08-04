import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { KixikilaRepository } from '@/src/repositories/kixikila.repository';
import { router, useFocusEffect } from 'expo-router';
import { Plus, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

const kixikilaRepo = new KixikilaRepository(db);

type Group = { id: string; name: string; contributionAmount: number; frequency: string };

export default function KixikilaList() {
  const [groups, setGroups] = useState<Group[]>([]);

  useFocusEffect(
    useCallback(() => {
      kixikilaRepo.getAllGroups().then(setGroups);
    }, [])
  );

  return (
    <View style={styles.container}>
      <ScreenHeader title="Kixikila" />

      {groups.length === 0 ? (
        <View style={styles.empty}>
          <Users color={COLORS.textMuted} size={40} />
          <Text style={styles.emptyText}>Ainda não tens nenhuma kixikila registada</Text>
          <Pressable style={styles.emptyCta} onPress={() => router.push('/(tabs)/mais/kixikila/novo')}>
            <Text style={styles.emptyCtaText}>Criar kixikila</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable style={styles.row} onPress={() => router.push(`/(tabs)/mais/kixikila/${item.id}`)}>
              <Text style={styles.rowName}>{item.name}</Text>
              <Text style={styles.rowMeta}>
                {item.contributionAmount.toLocaleString('pt-AO')} Kz / {item.frequency}
              </Text>
            </Pressable>
          )}
        />
      )}

      {groups.length > 0 && (
        <Pressable style={styles.fab} onPress={() => router.push('/(tabs)/mais/kixikila/novo')}>
          <Plus color="#FFFFFF" size={24} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { color: COLORS.textMuted, fontSize: 15, textAlign: 'center' },
  emptyCta: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24, marginTop: 8 },
  emptyCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  list: { padding: 20, gap: 10 },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16 },
  rowName: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  rowMeta: { color: COLORS.textMuted, fontSize: 13, marginTop: 4 },
  fab: {
    position: 'absolute', right: 20, bottom: 24, width: 56, height: 56, borderRadius: 28,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', elevation: 4,
  },
});