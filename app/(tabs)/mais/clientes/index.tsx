import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { router, useFocusEffect } from 'expo-router';
import { Plus, Search, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const customerRepo = new CustomerRepository(db);

type Customer = { id: string; type: 'cliente' | 'fornecedor'; name: string; phone: string | null };

type Filter = 'todos' | 'cliente' | 'fornecedor';

export default function ClientesFornecedores() {
  const [items, setItems] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');

  useFocusEffect(
    useCallback(() => {
      customerRepo.findAll().then(setItems);
    }, [])
  );

  const filtered = items.filter((i) => {
    const matchesSearch = i.name.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'todos' || i.type === filter;
    return matchesSearch && matchesFilter;
  });

  if (items.length === 0) {
    return (
      <View style={styles.empty}>
        <Users color="#8A8A8A" size={40} />
        <Text style={styles.emptyText}>Ainda não tens clientes ou fornecedores</Text>
        <Pressable style={styles.emptyCta} onPress={() => router.push('/(tabs)/mais/clientes/novo')}>
          <Text style={styles.emptyCtaText}>Adicionar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title='Cliente/Fornecedor' />
      <View style={styles.header}>
        <View style={styles.searchBox}>
          <Search color="#8A8A8A" size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="Procurar..."
            placeholderTextColor="#8A8A8A"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <Pressable style={styles.addBtn} onPress={() => router.push('/(tabs)/mais/clientes/novo')}>
          <Plus color="#FFFFFF" size={22} />
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        {(['todos', 'cliente', 'fornecedor'] as Filter[]).map((f) => (
          <Pressable
            key={f}
            style={[styles.filterChip, filter === f && styles.filterChipActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>
              {f === 'todos' ? 'Todos' : f === 'cliente' ? 'Clientes' : 'Fornecedores'}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/(tabs)/mais/clientes/${item.id}`)}>
            <View>
              <Text style={styles.rowName}>{item.name}</Text>
              {item.phone && <Text style={styles.rowPhone}>{item.phone}</Text>}
            </View>
            <View style={[styles.badge, item.type === 'fornecedor' && styles.badgeFornecedor]}>
              <Text style={styles.badgeText}>{item.type === 'cliente' ? 'Cliente' : 'Fornecedor'}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 14, gap: 8 },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 15, paddingVertical: 12 },
  addBtn: { width: 48, height: 48, borderRadius: 12, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 14 },
  filterChip: { backgroundColor: COLORS.surface, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  filterChipActive: { backgroundColor: COLORS.primary },
  filterChipText: { color: '#8A8A8A', fontSize: 13 },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  list: { padding: 20, gap: 10 },
  empty: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { color: '#8A8A8A', fontSize: 15, textAlign: 'center' },
  emptyCta: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24, marginTop: 8 },
  emptyCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  row: { backgroundColor: COLORS.surface, borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowName: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  rowPhone: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  badge: { backgroundColor: COLORS.primary, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 10 },
  badgeFornecedor: { backgroundColor: COLORS.danger },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
});