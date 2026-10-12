import { theme } from '@/src/constants/theme';
import { Phone, PhoneOff, Truck, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { db } from '../db/client';
import { ProductSupplierRepository } from '../repositories/product-supplier.repository';

const productSupplierRepo = new ProductSupplierRepository(db);

type Supplier = { id: string; name: string; phone: string | null };

type Props = {
  visible: boolean;
  productId: string | null;
  productName?: string;
  onClose: () => void;
};

// Componente Reutilizável: Reposição de Estoque via Chamada ao Fornecedor
export function CallSupplierModal({
  visible,
  productId,
  productName,
  onClose,
}: Props) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  useEffect(() => {
    if (visible && productId) {
      productSupplierRepo.getSuppliersForProduct(productId).then(setSuppliers);
    }
  }, [visible, productId]);

  function handleCall(phone: string) {
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Erro', 'Não foi possível abrir a aplicação de telefone.');
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.box}>
          {/* Header do Modal */}
          <View style={styles.header}>
            <View style={styles.headerTitleGroup}>
              <View style={styles.iconCircle}>
                <Truck size={20} color={theme.colors.primaryFixedDim} />
              </View>
              <View style={styles.headerTextGroup}>
                <Text style={styles.title}>Ligar para Fornecedor</Text>
                {productName && (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {productName}
                  </Text>
                )}
              </View>
            </View>

            <Pressable onPress={onClose} hitSlop={12} style={styles.closeIconBtn}>
              <X size={20} color={theme.colors.onSurfaceVariant} />
            </Pressable>
          </View>

          {/* Lista de Fornecedores / Estado Vazio */}
          {suppliers.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <PhoneOff size={28} color={theme.colors.outline} />
              </View>
              <Text style={styles.emptyTitle}>Sem fornecedor vinculado</Text>
              <Text style={styles.emptyText}>
                Não existe nenhum fornecedor registado para este produto.
              </Text>
            </View>
          ) : (
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={suppliers}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <View style={styles.row}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    <Text
                      style={[
                        styles.rowPhone,
                        !item.phone && styles.rowPhoneMissing,
                      ]}
                    >
                      {item.phone ?? 'Sem número registado'}
                    </Text>
                  </View>

                  <Pressable
                    style={[
                      styles.callBtn,
                      !item.phone && styles.callBtnDisabled,
                    ]}
                    onPress={() => item.phone && handleCall(item.phone)}
                    disabled={!item.phone}
                    hitSlop={8}
                  >
                    <Phone
                      color={
                        item.phone ? '#000000' : theme.colors.outline
                      }
                      size={18}
                    />
                  </Pressable>
                </View>
              )}
            />
          )}

          {/* Botão de Fechar Principal */}
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Fechar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  box: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.lg,
    padding: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextGroup: {
    flex: 1,
  },
  title: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    ...theme.typography.bodyMd,
    color: theme.colors.primaryFixedDim,
    fontSize: 13,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    maxHeight: 260,
  },
  listContent: {
    gap: theme.spacing.stackSm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  rowInfo: {
    flex: 1,
    marginRight: theme.spacing.stackMd,
  },
  rowName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 15,
    fontWeight: '700',
  },
  rowPhone: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    marginTop: 2,
  },
  rowPhoneMissing: {
    color: theme.colors.outline,
    fontStyle: 'italic',
  },
  callBtn: {
    width: 44,
    height: 44,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.primaryFixedDim,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callBtnDisabled: {
    backgroundColor: theme.colors.surfaceContainerHigh,
    opacity: 0.5,
  },
  emptyState: {
    paddingVertical: theme.spacing.stackLg,
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 13,
    textAlign: 'center',
  },
  closeBtn: {
    height: 48,
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: theme.spacing.stackLg,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  closeBtnText: {
    ...theme.typography.labelBold,
    color: theme.colors.onBackground,
    fontSize: 14,
  },
});