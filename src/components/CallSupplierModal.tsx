import { db } from '@/src/db/client';
import { ProductSupplierRepository } from '@/src/repositories/product-supplier.repository';
import { Phone, PhoneOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/colors';

const productSupplierRepo = new ProductSupplierRepository(db);

type Supplier = { id: string; name: string; phone: string | null };

type Props = {
  visible: boolean;
  productId: string | null;
  productName?: string;
  onClose: () => void;
};

// Reutilizável: chamado tanto do dashboard (Início) quanto da lista de Estoque
// sempre que o produto está com stock baixo e a utilizadora quer repor.
export function CallSupplierModal({ visible, productId, productName, onClose }: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  useEffect(() => {
    if (visible && productId) {
      productSupplierRepo.getSuppliersForProduct(productId).then(setSuppliers);
    }
  }, [visible, productId]);

  function handleCall(phone: string) {
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Erro', 'Não foi possível abrir o telefone.');
    });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.box}>
          <Text style={styles.title}>Ligar para fornecedor</Text>
          {productName && <Text style={styles.subtitle}>{productName}</Text>}

          {suppliers.length === 0 ? (
            <View style={styles.emptyState}>
              <PhoneOff color="#8A8A8A" size={32} />
              <Text style={styles.emptyText}>Nenhum fornecedor vinculado a este produto</Text>
            </View>
          ) : (
            <FlatList
              data={suppliers}
              keyExtractor={(item) => item.id}
              style={styles.list}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    <Text style={styles.rowPhone}>{item.phone ?? 'Sem número registado'}</Text>
                  </View>

                  <Pressable
                    style={[styles.callBtn, !item.phone && styles.callBtnDisabled]}
                    onPress={() => item.phone && handleCall(item.phone)}
                    disabled={!item.phone}
                  >
                    <Phone color="#FFFFFF" size={18} />
                  </Pressable>
                </View>
              )}
            />
          )}

          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Fechar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  box: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '70%' },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  subtitle: { color: '#8A8A8A', fontSize: 13, marginTop: 2, marginBottom: 12 },
  emptyState: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  emptyText: { color: '#8A8A8A', fontSize: 13, textAlign: 'center' },
  list: { marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.background,
  },
  rowInfo: { flex: 1 },
  rowName: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  rowPhone: { color: '#8A8A8A', fontSize: 13, marginTop: 2 },
  callBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  callBtnDisabled: { backgroundColor: COLORS.background },
  closeBtn: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  closeBtnText: { color: '#8A8A8A', fontSize: 14, fontWeight: '600' },
});