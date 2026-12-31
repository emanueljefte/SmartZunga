import { theme } from '@/src/constants/theme';
import { X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type DayStoriesData = {
  businessName: string;
  invoiceCount: number;
  totalSold: number;
  cashReceived: number;
  profit: number;
  receivable: number;
  lowStock: string[];
};

type Card = { bg: string; label: string; big: string; note?: string };

const kz = (n: number) => `${Math.round(n).toLocaleString('pt-AO')} Kz`;
const DURATION = 5000;

function buildCards(d: DayStoriesData): Card[] {
  const cards: Card[] = [];
  cards.push(
    d.invoiceCount > 0
      ? { bg: '#1B6B4A', label: 'Hoje vendeste', big: kz(d.totalSold), note: `${d.invoiceCount} ${d.invoiceCount === 1 ? 'venda' : 'vendas'}` }
      : { bg: '#1B6B4A', label: 'Hoje', big: 'Ainda sem vendas', note: 'Quando venderes, o resumo aparece aqui.' },
  );
  if (d.invoiceCount > 0) {
    const fiado = d.totalSold - d.cashReceived;
    cards.push({
      bg: '#1F5FA8',
      label: 'Recebeste',
      big: kz(d.cashReceived),
      note: fiado > 0 ? `${kz(fiado)} ficaram na caderneta` : 'Tudo pago na hora',
    });
    cards.push(
      d.profit >= 0
        ? { bg: '#7A4FB5', label: 'Lucro de hoje', big: kz(d.profit), note: 'Já com os gastos descontados' }
        : { bg: '#B3412E', label: 'Hoje estás no prejuízo', big: kz(Math.abs(d.profit)), note: 'Pode ser o custo de uma leva aberta. Vê em "Levas abertas".' },
    );
  }
  cards.push({
    bg: '#C07A12',
    label: 'Quem te deve',
    big: kz(d.receivable),
    note: d.receivable > 0 ? 'Cobra pelo WhatsApp na Caderneta' : 'Ninguém te deve nada 🎉',
  });
  if (d.lowStock.length > 0) {
    const names = d.lowStock.slice(0, 3).join(', ') + (d.lowStock.length > 3 ? '…' : '');
    cards.push({ bg: '#8A3A3A', label: 'A acabar', big: `${d.lowStock.length} ${d.lowStock.length === 1 ? 'produto' : 'produtos'}`, note: names });
  }
  return cards;
}

/** Resumo do dia em cartões, como os stories: toca à direita para avançar, à esquerda para voltar. */
export function DayStories({ visible, onClose, data }: { visible: boolean; onClose: () => void; data: DayStoriesData }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cards = buildCards(data);
  const [i, setI] = useState(0);
  const fill = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setI(0);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    fill.setValue(0);
    const anim = Animated.timing(fill, { toValue: 1, duration: DURATION, easing: Easing.linear, useNativeDriver: false });
    anim.start(({ finished }) => {
      if (!finished) return;
      if (i >= cards.length - 1) onClose();
      else setI((x) => x + 1);
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, i]);

  const card = cards[Math.min(i, cards.length - 1)];
  const go = (dir: 1 | -1) => {
    if (dir === 1) {
      if (i >= cards.length - 1) onClose();
      else setI(i + 1);
    } else if (i > 0) setI(i - 1);
    else setI(0);
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: card.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.bars}>
          {cards.map((_, k) => (
            <View key={k} style={styles.track}>
              <Animated.View
                style={[
                  styles.bar,
                  { width: k < i ? '100%' : k === i ? fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) : '0%' },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.top}>
          <Text style={styles.biz} numberOfLines={1}>{data.businessName}</Text>
          <Pressable onPress={onClose} hitSlop={14}>
            <X size={26} color="#fff" />
          </Pressable>
        </View>

        <View style={styles.body}>
          <Text style={styles.label}>{card.label}</Text>
          <Text style={[styles.big, width < 360 && { fontSize: 38 }]} adjustsFontSizeToFit numberOfLines={2}>{card.big}</Text>
          {!!card.note && <Text style={styles.note}>{card.note}</Text>}
        </View>

        {/* Zonas de toque, como nos stories */}
        <View style={styles.taps} pointerEvents="box-none">
          <Pressable style={{ flex: 1 }} onPress={() => go(-1)} />
          <Pressable style={{ flex: 2 }} onPress={() => go(1)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16 },
  bars: { flexDirection: 'row', gap: 4 },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  bar: { height: 3, backgroundColor: '#fff' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, zIndex: 2 },
  biz: { color: '#fff', fontSize: 15, fontWeight: '700', flex: 1, opacity: 0.9 },
  body: { flex: 1, justifyContent: 'center', gap: 12 },
  label: { color: 'rgba(255,255,255,0.9)', fontSize: 20, fontWeight: '700' },
  big: { color: '#fff', fontSize: 48, fontWeight: '900', lineHeight: 56 },
  note: { color: 'rgba(255,255,255,0.9)', fontSize: 17, lineHeight: 24 },
  taps: { position: 'absolute', top: 90, bottom: 0, left: 0, right: 0, flexDirection: 'row' },
});
