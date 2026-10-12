import { StyleSheet, View } from 'react-native';
import { Skeleton } from './Skeleton';

// Imita a forma de uma linha de lista genérica (avatar/thumb + 2 linhas de texto + valor à direita)
// — usado em Faturas, Estoque, Caderneta enquanto os dados reais carregam.
export function SkeletonListRow() {
  return (
    <View style={styles.row}>
      <Skeleton width={44} height={44} borderRadius={10} />
      <View style={styles.info}>
        <Skeleton width="60%" height={14} borderRadius={4} />
        <Skeleton width="35%" height={11} borderRadius={4} style={{ marginTop: 6 }} />
      </View>
      <Skeleton width={60} height={16} borderRadius={4} />
    </View>
  );
}

export function SkeletonList({ count = 5 }: { count?: number }) {
  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonListRow key={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1 },
});