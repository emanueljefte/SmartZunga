import { ArrowRight, BookOpen, Package, ShoppingCart, TrendingUp } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import theme from '@/src/constants/theme';
import { router } from 'expo-router';

const SLIDES = [
  { Icon: ShoppingCart, title: 'Vende em segundos', text: 'Toca nos produtos, ou mantém o microfone premido e fala o que vendeste. O troco é calculado por ti.' },
  { Icon: TrendingUp, title: 'Sabe quanto lucras', text: 'Diz quanto custou a mercadoria e a app mostra o lucro de cada venda, de cada produto e de cada leva.' },
  { Icon: Package, title: 'Controla o teu stock', text: 'Vê o que tens, o que está a acabar e regista as compras e os gastos (transporte, taxas) num só lugar.' },
  { Icon: BookOpen, title: 'Caderneta e poupança', text: 'Anota quem te deve, cobra pelo WhatsApp com um toque, desliza para marcar como pago e guarda uma parte do lucro.' },
];

export default function BoasVindas() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ref = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const finish = () => router.replace('/onboarding');
  const next = () => {
    if (last) return finish();
    ref.current?.scrollTo({ x: (index + 1) * width, animated: true });
    setIndex(index + 1);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.top}>
        {!last && (
          <Pressable onPress={finish} hitSlop={12}>
            <Text style={styles.skip}>Saltar</Text>
          </Pressable>
        )}
      </View>

      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {SLIDES.map(({ Icon, title, text }) => (
          <View key={title} style={[styles.slide, { width }]}>
            <View style={styles.iconCircle}>
              <Icon size={56} color={theme.colors.primary} />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.text}>{text}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>

      <Pressable style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} onPress={next}>
        <Text style={styles.btnText}>{last ? 'Começar' : 'Seguinte'}</Text>
        <ArrowRight size={20} color={theme.colors.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  top: { height: 40, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 20 },
  skip: { fontSize: 15, fontWeight: '600', color: theme.colors.onSurfaceVariant },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
  iconCircle: { width: 128, height: 128, borderRadius: 64, backgroundColor: theme.colors.primaryContainer, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: theme.colors.onBackground, textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 24, color: theme.colors.onSurfaceVariant, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.outlineVariant },
  dotOn: { width: 24, backgroundColor: theme.colors.primary },
  btn: { marginHorizontal: 24, height: 52, borderRadius: 16, backgroundColor: theme.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { fontSize: 16, fontWeight: '800', color: theme.colors.onPrimary },
});
