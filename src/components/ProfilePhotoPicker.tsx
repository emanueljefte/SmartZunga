import { theme } from '@/src/constants/theme';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, User } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { saveToAppStorage } from '../services/photo.service';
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

type Props = { photoUri: string | null; onChange: (uri: string) => void; size?: number };

export function ProfilePhotoPicker({ photoUri, onChange, size = 96 }: Props) {
  const [showOptions, setShowOptions] = useState(false);

async function handleTakePhoto() {
  setShowOptions(false);
  markTrustedSystemTransition();
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') return;
  const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.5 });
  if (!result.canceled) {
    const uri = await saveToAppStorage(result.assets[0].uri, photoUri!);
    onChange(`${uri}?t=${Date.now()}`); // query string força o Image a não usar cache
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
        <View style={styles.badge}>
          <Camera color={theme.colors.onPrimary} size={14} />
        </View>
      </Pressable>

      <Modal visible={showOptions} transparent animationType="slide" onRequestClose={() => setShowOptions(false)}>
        <Pressable style={styles.overlay} onPress={() => setShowOptions(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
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
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  photoBox: { backgroundColor: theme.colors.surfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.colors.background },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', paddingBottom: theme.spacing.touchTargetMin },
  sheet: { backgroundColor: theme.colors.surfaceContainerLowest, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 },
  optionText: { color: theme.colors.onSurface, fontSize: 15 },
  cancelOption: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  cancelText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
});