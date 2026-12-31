import { theme } from '@/src/constants/theme';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, User } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { CenteredModal } from './CenteredModal';
import { markTrustedSystemTransition } from '../services/security.service';

const profileDir = new Directory(Paths.document, 'profile');

async function saveProfilePhoto(tempUri: string): Promise<string> {
  if (!profileDir.exists) profileDir.create({ intermediates: true });
  const destFile = new File(profileDir, 'avatar.jpg');

  if (destFile.exists) {
    destFile.delete();
  }

  const sourceFile = new File(tempUri);
  sourceFile.copy(destFile);
  return `${destFile.uri}?t=${Date.now()}`;
}

type Props = { photoUri: string | null; onChange: (uri: string) => void; size?: number; compact?: boolean };

export function ProfilePhotoPicker({ photoUri, onChange, size = 96, compact = false }: Props) {
  const [showOptions, setShowOptions] = useState(false);

async function handleTakePhoto() {
  setShowOptions(false);
  markTrustedSystemTransition();
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') return;
  const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.5 });
  if (!result.canceled) {
    onChange(await saveProfilePhoto(result.assets[0].uri));
  }
}

  async function handlePickGallery() {
    setShowOptions(false);
    markTrustedSystemTransition();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') return;
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.5 });
    if (!result.canceled) onChange(await saveProfilePhoto(result.assets[0].uri));
  }

  return (
    <View style={styles.container}>
      <Pressable style={[styles.photoBox, { width: size, height: size, borderRadius: size / 2 }]} onPress={() => setShowOptions(true)}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
          <User color={theme.colors.outline} size={size * 0.45} />
        )}
        <View style={[styles.badge, compact && styles.badgeCompact]}>
          <Camera color={theme.colors.onPrimary} size={compact ? 9 : 14} />
        </View>
      </Pressable>

      <CenteredModal visible={showOptions} onClose={() => setShowOptions(false)}>
        <Pressable style={styles.option} onPress={handleTakePhoto}>
          <Camera color={theme.colors.onSurface} size={20} />
          <Text style={styles.optionText}>Tirar foto</Text>
        </Pressable>
        <Pressable style={styles.option} onPress={handlePickGallery}>
          <ImageIcon color={theme.colors.onSurface} size={20} />
          <Text style={styles.optionText}>Escolher da galeria</Text>
        </Pressable>
        <Pressable style={styles.cancelOption} onPress={() => setShowOptions(false)}>
          <Text style={styles.cancelText}>Cancelar</Text>
        </Pressable>
      </CenteredModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  photoBox: { backgroundColor: theme.colors.surfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.colors.background },
  badgeCompact: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 },
  optionText: { color: theme.colors.onSurface, fontSize: 15 },
  cancelOption: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  cancelText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
});