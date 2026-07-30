import { initDatabase } from '@/src/db/client';
import { getOnboardingStatus } from '@/src/repositories/settings.repository';
import { isLockEnabled } from '@/src/services/security.service';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';


export default function SplashScreen() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bootstrap();
  }, []);

  async function bootstrap() {
    try {
      await initDatabase();
      const hasCompletedOnboarding = await getOnboardingStatus();

      if (!hasCompletedOnboarding) {
      router.replace('/onboarding');
      return;
    }

    const locked = await isLockEnabled();
    router.replace(locked ? '/lock' : '/(tabs)');
    } catch (err) {
      // Falha crítica (ex: DB corrompida) — não deixa o utilizador preso no splash
      console.log(err);
      
      setError('Não foi possível abrir a aplicação. Tenta novamente.');
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>💰</Text>
      <Text style={styles.title}>Nome do App</Text>

      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <ActivityIndicator size="large" color="#e8a94d" style={styles.loader} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0e0e11',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    fontSize: 64,
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: '#ffffff',
  },
  loader: {
    marginTop: 32,
  },
  error: {
    marginTop: 32,
    color: '#e8a94d',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});