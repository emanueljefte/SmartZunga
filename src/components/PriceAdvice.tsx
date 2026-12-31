import { theme } from '@/src/constants/theme';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const kz = (n: number) => `${Math.round(n).toLocaleString('pt-AO')} Kz`;
/** Preço para ganhar ~30%, arredondado para cima a 50 Kz. */
export const suggestPrice = (cost: number) => Math.ceil((cost * 1.3) / 50) * 50;

/**
 * Avisa quando, com o custo conhecido, o preço dá prejuízo (ou ganho curto)
 * e sugere um preço de venda.
 */
export function PriceAdvice({ cost, price, onUse, compact = false }: { cost: number; price: number; onUse?: (p: number) => void; compact?: boolean }) {
  if (!(cost > 0)) return null;
  const sug = suggestPrice(cost);
  const use = onUse ? (
    <Pressable onPress={() => onUse(sug)} hitSlop={8}>
      <Text style={styles.use}>Usar {kz(sug)}</Text>
    </Pressable>
  ) : null;

  if (!(price > 0)) {
    return (
      <View style={[styles.box, styles.info, compact && styles.compact]}>
        <Text style={styles.text}>Custo por unidade: {kz(cost)}. Para ganhares uns 30%, vende a {kz(sug)}.</Text>
        {use}
      </View>
    );
  }
  const gain = price - cost;
  const pct = (gain / price) * 100;
  if (gain < 0) {
    return (
      <View style={[styles.box, styles.bad, compact && styles.compact]}>
        <Text style={[styles.text, { color: theme.colors.error }]}>
          Prejuízo: custa {kz(cost)} e vendes a {kz(price)}, perdes {kz(-gain)} em cada unidade. Para não perderes, vende a pelo menos {kz(Math.ceil(cost))}. Sugestão: {kz(sug)}.
        </Text>
        {use}
      </View>
    );
  }
  if (pct < 15) {
    return (
      <View style={[styles.box, styles.warn, compact && styles.compact]}>
        <Text style={styles.text}>Ganho pequeno: só {kz(gain)} por unidade ({Math.round(pct)}%). Sugestão: {kz(sug)}.</Text>
        {use}
      </View>
    );
  }
  return (
    <View style={[styles.box, styles.ok, compact && styles.compact]}>
      <Text style={styles.text}>Ganhas {kz(gain)} por unidade ({Math.round(pct)}%).</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 10, padding: 12, borderRadius: 12, gap: 6 },
  compact: { marginTop: 4, padding: 8 },
  text: { fontSize: 12, fontWeight: '600', color: theme.colors.onSurface, lineHeight: 17 },
  use: { fontSize: 13, fontWeight: '800', color: theme.colors.primary },
  info: { backgroundColor: theme.colors.primaryContainer },
  bad: { backgroundColor: '#FDECEA' },
  warn: { backgroundColor: '#FFF4D6' },
  ok: { backgroundColor: '#E8F5E9' },
});
