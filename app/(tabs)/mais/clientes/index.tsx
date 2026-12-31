import { AvatarInitials } from "@/src/components/AvatarInitials";
import { theme } from "@/src/constants/theme";
import { InvoiceRepository } from "@/src/repositories/invoice.repository";
import { openWhatsApp } from "@/src/utils/whatsapp";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { db } from "@/src/db/client";
import { useResetOnTabBlur } from "@/src/hooks/useResetOnTabBlur";
import { CustomerRepository } from "@/src/repositories/customer.repository";
import { usePullRefresh } from "@/src/hooks/usePullRefresh";
import { router, useFocusEffect } from "expo-router";
import {
  ArrowLeft,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const customerRepo = new CustomerRepository(db);
const invoiceRepo = new InvoiceRepository(db);

type Customer = {
  id: string;
  type: "cliente" | "fornecedor";
  name: string;
  phone: string | null;
  photoUri?: string | null;
};

type TabFilter = "cliente" | "fornecedor";

export default function ClientesFornecedores() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Customer[]>([]);
  const swipeRefs = useRef<Record<string, { close: () => void } | null>>({});
  const [owedById, setOwedById] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [activeTab, setActiveTab] = useState<TabFilter>("cliente");

  // Pesquisa e separador não sobrevivem a uma saída desta tab.
  useResetOnTabBlur(() => {
    setSearch("");
    setIsSearching(false);
    setActiveTab("cliente");
  });

  const reload = useCallback(async () => {
    const [list, debts] = await Promise.all([
      customerRepo.findAll(),
      invoiceRepo.getDebtsByCustomer(),
    ]);
    const map: Record<string, number> = {};
    for (const d of debts) if (d.customerId) map[d.customerId] = Number(d.totalOwed) || 0;
    setOwedById(map);
    setItems(list);
  }, []);
  const { refreshing, onRefresh } = usePullRefresh(reload);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const filtered = items.filter((i) => {
    const matchesSearch =
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      (i.phone && i.phone.includes(search));
    const matchesType = i.type === activeTab;
    return matchesSearch && matchesType;
  });

  const handleCall = (phone: string) => {
    Linking.openURL(`tel:${phone}`);
  };

  const handleMessage = (phone: string) => {
    openWhatsApp(phone, "");
  };

  const handleCloseSearch = () => {
    setSearch("");
    setIsSearching(false);
  };

  return (
    <View style={styles.container}>
      {/* 1. Header do Ecrã ajustado com Safe Area */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 16),
            height: 60 + Math.max(insets.top, 16),
          },
        ]}
      >
        <Pressable
          style={styles.avatarUserBtn}
          onPress={() => router.back()}
          hitSlop={12}
        >
          <ArrowLeft size={22} color={theme.colors.onBackground} />
        </Pressable>

        {isSearching ? (
          <View style={styles.searchBoxInline}>
            <TextInput
              style={styles.searchInput}
              placeholder="Pesquisar contacto..."
              placeholderTextColor={theme.colors.placeholder}
              value={search}
              onChangeText={setSearch}
              autoFocus
            />
            <Pressable onPress={handleCloseSearch} hitSlop={8}>
              <X size={18} color={theme.colors.onSurfaceVariant} />
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Contactos
            </Text>
            <Pressable
              style={styles.iconBtn}
              onPress={() => setIsSearching(true)}
              hitSlop={12}
            >
              <Search size={22} color={theme.colors.onBackground} />
            </Pressable>
          </>
        )}
      </View>

      {/* 2. Toggle Segmentado (Clientes vs Fornecedores) */}
      <View style={styles.tabContainer}>
        <Pressable
          style={[
            styles.tabBtn,
            activeTab === "cliente" && styles.tabBtnActive,
          ]}
          onPress={() => setActiveTab("cliente")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "cliente" && styles.tabTextActive,
            ]}
          >
            Clientes
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.tabBtn,
            activeTab === "fornecedor" && styles.tabBtnActive,
          ]}
          onPress={() => setActiveTab("fornecedor")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "fornecedor" && styles.tabTextActive,
            ]}
          >
            Fornecedores
          </Text>
        </Pressable>
      </View>

      {/* 3. Lista de Contactos */}
      <FlatList
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
        keyboardShouldPersistTaps="handled"
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 90 },
        ]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIconCircle}>
              <Users color={theme.colors.outline} size={36} />
            </View>
            <Text style={styles.emptyTitle}>Sem contactos registados</Text>
            <Text style={styles.emptySubtext}>
              Nenhum {activeTab === "cliente" ? "cliente" : "fornecedor"}{" "}
              encontrado.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const owed = owedById[item.id] ?? 0;
          const card = (
            <Pressable
              style={styles.contactCard}
              onPress={() => router.push(`/(tabs)/mais/clientes/${item.id}`)}
            >
              <View style={styles.cardLeft}>
                <AvatarInitials name={item.name} photoUri={item.photoUri} size={48} />
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {owed > 0 ? (
                    <Text style={styles.owedText} numberOfLines={1}>
                      {item.type === "cliente" ? "Deve" : "Deves"} Kz {owed.toLocaleString("pt-AO")}
                    </Text>
                  ) : item.phone ? (
                    <Text style={styles.contactPhone} numberOfLines={1}>
                      {item.phone}
                    </Text>
                  ) : null}
                </View>
              </View>

              {item.phone && (
                <View style={styles.actionButtonsRow}>
                  <Pressable
                    style={styles.actionIconBtn}
                    onPress={() => handleCall(item.phone!)}
                    hitSlop={8}
                  >
                    <Phone size={18} color={theme.colors.primary} fill={theme.colors.primary} />
                  </Pressable>
                  <Pressable
                    style={styles.actionIconBtn}
                    onPress={() => handleMessage(item.phone!)}
                    hitSlop={8}
                  >
                    <MessageSquare size={18} color={theme.colors.tertiary} />
                  </Pressable>
                </View>
              )}
            </Pressable>
          );
          if (!item.phone) return <View style={{ marginBottom: theme.spacing.stackSm }}>{card}</View>;
          return (
            <ReanimatedSwipeable
              ref={(r) => {
                swipeRefs.current[item.id] = r;
              }}
              containerStyle={{ marginBottom: theme.spacing.stackSm }}
              overshootLeft={false}
              overshootRight={false}
              renderLeftActions={() => (
                <View style={[styles.swipeAct, { backgroundColor: theme.colors.primary, alignItems: "flex-start" }]}>
                  <Phone size={20} color="#fff" />
                  <Text style={styles.swipeActTxt}>Ligar</Text>
                </View>
              )}
              renderRightActions={() => (
                <View style={[styles.swipeAct, { backgroundColor: "#25D366", alignItems: "flex-end" }]}>
                  <MessageSquare size={20} color="#fff" />
                  <Text style={styles.swipeActTxt}>WhatsApp</Text>
                </View>
              )}
              onSwipeableOpen={(direction) => {
                swipeRefs.current[item.id]?.close();
                if (direction === "left") handleCall(item.phone!);
                else handleMessage(item.phone!);
              }}
            >
              {card}
            </ReanimatedSwipeable>
          );
        }}
      />

      {/* 4. FAB - Novo Contacto posicionado considerando o Safe Area */}
      <Pressable
        style={[
          styles.fab,
          { bottom: Math.max(insets.bottom, theme.spacing.marginMobile) + 8 },
        ]}
        onPress={() =>
          router.push(`/(tabs)/mais/clientes/novo?type=${activeTab}`)
        }
      >
        <Plus size={28} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.marginMobile,
    paddingBottom: theme.spacing.stackMd,
  },
  avatarUserBtn: {
    width: 38,
    height: 38,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.onBackground,
    letterSpacing: -0.3,
  },
  iconBtn: {
    padding: 6,
  },
  searchBoxInline: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.full,
    paddingHorizontal: theme.spacing.stackMd,
    marginHorizontal: theme.spacing.stackSm,
    height: 40,
  },
  searchInput: {
    flex: 1,
    ...theme.typography.bodyLg,
    color: theme.colors.onBackground,
    fontSize: 14,
    paddingVertical: 0,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: theme.colors.surfaceContainerLow,
    borderRadius: theme.rounded.md,
    marginHorizontal: theme.spacing.marginMobile,
    padding: 4,
    marginBottom: theme.spacing.stackLg,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: theme.rounded.sm,
  },
  tabBtnActive: {
    backgroundColor: theme.colors.surfaceContainerHigh,
  },
  tabText: {
    ...theme.typography.labelBold,
    color: theme.colors.onSurfaceVariant,
    fontSize: 15,
  },
  tabTextActive: {
    color: theme.colors.onBackground,
  },
  listContent: {
    paddingHorizontal: theme.spacing.marginMobile,
  },
  owedText: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.colors.error,
    marginTop: 2,
  },
  swipeAct: {
    width: 110,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderRadius: theme.rounded.md,
    gap: 2,
  },
  swipeActTxt: { color: "#fff", fontSize: 12, fontWeight: "800" },
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: theme.rounded.md,
    padding: theme.spacing.stackMd,
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
    gap: theme.spacing.stackSm,
  },
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.stackMd,
    flex: 1,
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.full,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.tertiary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarLetter: {
    ...theme.typography.headlineMd,
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
    fontSize: 17,
  },
  contactPhone: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
    fontSize: 14,
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: theme.spacing.stackSm,
  },
  actionIconBtn: {
    width: 40,
    height: 40,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  empty: {
    paddingVertical: 60,
    alignItems: "center",
    gap: theme.spacing.stackSm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerLow,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    ...theme.typography.headlineMd,
    color: theme.colors.onBackground,
  },
  emptySubtext: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  fab: {
    position: "absolute",
    right: theme.spacing.marginMobile,
    width: 60,
    height: 60,
    borderRadius: theme.rounded.lg,
    backgroundColor: theme.colors.primary,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
});
