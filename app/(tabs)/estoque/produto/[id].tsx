import { ScreenHeader } from '@/src/components/ScreenHeader';
import { COLORS } from '@/src/constants/colors';
import { db } from '@/src/db/client';
import { CustomerRepository } from '@/src/repositories/customer.repository';
import { InventoryRepository } from '@/src/repositories/inventory.repository';
import { ProductSupplierRepository } from '@/src/repositories/product-supplier.repository';
import { ProductRepository } from '@/src/repositories/product.repository';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Minus, Plus, UserPlus, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const productRepo = new ProductRepository(db);
const inventoryRepo = new InventoryRepository(db);
const customerRepo = new CustomerRepository(db);
const productSupplierRepo = new ProductSupplierRepository(db);


type Product = { id: string; name: string; unit: string; salePrice: number };
type Movement = { id: string; type: 'entrada' | 'saida' | 'ajuste' | null; quantity: number; reason: string | null; createdAt: Date };
type Supplier = { id: string; name: string; phone: string | null };

export default function ProdutoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [stock, setStock] = useState(0);
  const [modalType, setModalType] = useState<'entrada' | 'saida' | null>(null);
  const [amount, setAmount] = useState('');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
const [allSuppliers, setAllSuppliers] = useState<Supplier[]>([]);
const [showSupplierPicker, setShowSupplierPicker] = useState(false);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [id])
  );

  async function load() {
  const [p, movs, currentStock, linkedSuppliers] = await Promise.all([
    productRepo.findById(id),
    inventoryRepo.getMovementsByProduct(id),
    inventoryRepo.getCurrentStock(id),
    productSupplierRepo.getSuppliersForProduct(id),
  ]);
  setProduct(p);
  setMovements(movs.reverse());
  setStock(currentStock);
  setSuppliers(linkedSuppliers);
}

async function openSupplierPicker() {
  const all = await customerRepo.findAll();
  const fornecedores = all.filter((c) => c.type === 'fornecedor');
  setAllSuppliers(fornecedores.filter((f) => !suppliers.some((s) => s.id === f.id)));
  setShowSupplierPicker(true);
}

async function handleLinkSupplier(supplier: Supplier) {
  await productSupplierRepo.link(id, supplier.id);
  setShowSupplierPicker(false);
  load();
}

async function handleUnlinkSupplier(supplierId: string) {
  await productSupplierRepo.unlink(id, supplierId);
  load();
}

  async function confirmMovement() {
    const quantity = Number(amount);
    if (!modalType || quantity <= 0) return;

    await inventoryRepo.addMovement({
      productId: id,
      type: modalType,
      quantity,
      reason: modalType === 'entrada' ? 'compra' : 'ajuste manual',
    });

    setAmount('');
    setModalType(null);
    load();
  }

  if (!product) return null;

  return (
    <View style={styles.container}>
      <ScreenHeader title={`Estoque de ${product.name}`} onEdit={() => setModalType('ajuste')} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
  <View style={styles.stockHeader}>
    <Text style={styles.stock}>{stock} {stock > 1 && product.unit !== 'kg' ? `${product.unit}s` : product.unit}</Text>
    <Text style={styles.stockLabel}>em estoque</Text>
  </View>

  <View style={styles.actionRow}>
    <Pressable style={[styles.actionBtn, styles.actionEntrada]} onPress={() => setModalType('entrada')}>
      <Plus color="#FFFFFF" size={18} />
      <Text style={styles.actionText}>Entrada</Text>
    </Pressable>
    <Pressable style={[styles.actionBtn, styles.actionSaida]} onPress={() => setModalType('saida')}>
      <Minus color="#FFFFFF" size={18} />
      <Text style={styles.actionText}>Saída</Text>
    </Pressable>
  </View>

  <View style={styles.suppliersSection}>
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>Fornecedores</Text>
      <Pressable onPress={openSupplierPicker} hitSlop={8}>
        <UserPlus color={COLORS.primary} size={20} />
      </Pressable>
    </View>

    {suppliers.length === 0 ? (
      <Text style={styles.emptyText}>Nenhum fornecedor vinculado</Text>
    ) : (
      suppliers.map((s) => (
        <View key={s.id} style={styles.supplierRow}>
          <View style={styles.supplierInfo}>
            <Text style={styles.supplierName}>{s.name}</Text>
            {s.phone && <Text style={styles.supplierPhone}>{s.phone}</Text>}
          </View>
          <Pressable style={styles.unlinkBtn} onPress={() => handleUnlinkSupplier(s.id)} hitSlop={8}>
            <X color="#8A8A8A" size={16} />
          </Pressable>
        </View>
      ))
    )}
  </View>

  <Text style={styles.historyTitle}>Histórico</Text>
  {movements.map((item) => (
    <View key={item.id} style={styles.movRow}>
      <View>
        <Text style={styles.movReason}>{item.reason ?? item.type}</Text>
        <Text style={styles.movDate}>
          {new Date(item.createdAt).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
        </Text>
      </View>
      <Text style={[styles.movQty, item.type === 'saida' ? styles.movOut : styles.movIn]}>
        {item.type === 'saida' ? '-' : '+'}{item.quantity}
      </Text>
    </View>
  ))}
</ScrollView>

      <Modal visible={modalType !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {modalType === 'entrada' ? 'Registar entrada' : 'Registar saída'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Quantidade"
              placeholderTextColor="#8A8A8A"
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => { setModalType(null); setAmount(''); }}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.modalConfirm} onPress={confirmMovement}>
                <Text style={styles.modalConfirmText}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingTop: 4, paddingBottom: 40, gap: 6 },
stockHeader: { alignItems: 'center', marginBottom: 8 },
suppliersSection: { backgroundColor: '#1A1A1A', borderRadius: 16, padding: 16, marginTop: 20 },
sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
sectionTitle: { color: '#8A8A8A', fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
emptyText: { color: '#8A8A8A', fontSize: 13, fontStyle: 'italic' },
supplierRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.background },
supplierInfo: { flex: 1 },
supplierName: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
supplierPhone: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
unlinkBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  header: { padding: 20, alignItems: 'center' },
  name: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  stock: { color: '#FFFFFF', fontSize: 40, fontWeight: '700', marginTop: 8 },
  stockLabel: { color: '#8A8A8A', fontSize: 13 },
  actionRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20 },
  actionBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 14 },
  actionEntrada: { backgroundColor: COLORS.primary },
  actionSaida: { backgroundColor: COLORS.danger },
  actionText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  historyTitle: { color: '#8A8A8A', fontSize: 13, paddingHorizontal: 20, marginTop: 24, marginBottom: 8 },
  list: { paddingHorizontal: 20, gap: 8 },
  movRow: { backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, flexDirection: 'row', justifyContent: 'space-between' },
  movReason: { color: '#FFFFFF', fontSize: 14, textTransform: 'capitalize' },
  movDate: { color: '#8A8A8A', fontSize: 12, marginTop: 2 },
  movQty: { fontSize: 15, fontWeight: '700' },
  movIn: { color: COLORS.primary },
  movOut: { color: COLORS.danger },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  modalBox: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, width: '85%' },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 12 },
  modalInput: { backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 18, color: '#FFFFFF', textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalCancel: { flex: 1, backgroundColor: COLORS.background, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalCancelText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
  modalConfirm: { flex: 1, backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  modalConfirmText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});