import { theme } from '@/src/constants/theme';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type ProductMode = 'revenda' | 'faco_sei' | 'faco_nao_sei';

const MODES: { value: ProductMode; title: string; example: string }[] = [
  { value: 'revenda', title: 'Compro e revendo', example: 'Gasosa, água, salsicha, fuba, sabão.' },
  { value: 'faco_sei', title: 'Eu faço e sei quantos saem', example: 'Com 1 kg de farinha faço 50 bolinhos.' },
  { value: 'faco_nao_sei', title: 'Eu faço e não sei quantos saem', example: 'Pipoca, ou bolinho que muda de dia para dia.' },
];

/** 1.º passo do cadastro: 3 cartões com exemplos, em vez de perguntas técnicas. */
export function ProductModeCards({ value, onChange }: { value: ProductMode; onChange: (m: ProductMode) => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Como é este produto?</Text>
      {MODES.map((m) => {
        const on = value === m.value;
        return (
          <Pressable key={m.value} style={[styles.card, on && styles.cardOn]} onPress={() => onChange(m.value)}>
            <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.dot} />}</View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{m.title}</Text>
              <Text style={styles.example}>{m.example}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginBottom: 16 },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface, marginBottom: 2 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: theme.colors.surfaceContainerLowest, borderWidth: 1.5, borderColor: theme.colors.outlineVariant },
  cardOn: { borderColor: theme.colors.primary, backgroundColor: theme.colors.surfaceContainerLow },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: theme.colors.outline, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: theme.colors.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.primary },
  name: { fontSize: 15, fontWeight: '700', color: theme.colors.onSurface },
  example: { fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 2 },
});
