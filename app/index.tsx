import theme from '@/src/constants/theme';
import { initDatabase } from '@/src/db/client';
import { getOnboardingStatus } from '@/src/repositories/settings.repository';
import { isLockEnabled } from '@/src/services/security.service';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const SplashIcon = require('@/assets/images/splash-icon.png')

export default function SplashScreen() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bootstrap();
  }, []);

  async function bootstrap() {
    try {
      setError(null);
      await initDatabase();
      const hasCompletedOnboarding = await getOnboardingStatus();

      if (!hasCompletedOnboarding) {
        router.replace('/onboarding');
        return;
      }

      const locked = await isLockEnabled();
    router.replace(locked ? '/lock' : '/(tabs)');

    } catch (err) {
      console.log(err);
      setError('Não foi possível abrir a aplicação. Tenta novamente.');
    }
  }

  return (
    <View style={styles.container}>
      {/* Ícone dentro do container circular */}
      <View style={styles.iconContainer}>
        <Image source={SplashIcon} style={{objectFit: 'contain', width: 120,}} />
      </View>

      {/* Nome da App */}
      <Text style={styles.title}>SmartZunga</Text>

      {/* Área de estado (Loading ou Erro) */}
      <View style={styles.statusContainer}>
        {error ? (
          <View style={styles.errorWrapper}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={bootstrap} activeOpacity={0.8}>
              <Text style={styles.retryText}>Tentar Novamente</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.loadingWrapper}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
            <Text style={styles.loadingText}>Carregando...</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.marginMobile,
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: theme.rounded.full,
    backgroundColor: theme.colors.surfaceContainerHigh,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.stackLg,
    // Borda fina para dar estrutura conforme o design system
    borderWidth: 1,
    borderColor: theme.colors.outlineVariant,
  },
  title: {
    ...theme.typography.headlineLg,
    color: theme.colors.onBackground,
    marginBottom: theme.spacing.stackLg,
  },
  statusContainer: {
    height: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingWrapper: {
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  loadingText: {
    ...theme.typography.bodyMd,
    color: theme.colors.onSurfaceVariant,
  },
  errorWrapper: {
    alignItems: 'center',
    gap: theme.spacing.stackSm,
  },
  errorText: {
    ...theme.typography.bodyMd,
    color: theme.colors.error,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: theme.spacing.stackSm,
    paddingVertical: theme.spacing.stackSm,
    paddingHorizontal: theme.spacing.stackMd,
    backgroundColor: theme.colors.primaryContainer,
    borderRadius: theme.rounded.sm,
  },
  retryText: {
    ...theme.typography.labelBold,
    color: theme.colors.onPrimaryContainer,
  },
});