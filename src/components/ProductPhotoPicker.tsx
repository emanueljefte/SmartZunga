import * as ImagePicker from 'expo-image-picker';
import { Camera, Image as ImageIcon, Package } from 'lucide-react-native';
import { useState } from 'react';
import { ActionSheetIOS, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import theme from '../constants/theme';
import { pickFromGallery, saveToAppStorage } from '../services/photo.service';
import { markTrustedSystemTransition } from '../services/security.service';


type Props = {
  productId: string;
  photoUri: string | null;
  onChange: (uri: string | null) => void;
  size?: number;
};

export function ProductPhotoPicker({ productId, photoUri, onChange, size = 110 }: Props) {
  const [showOptions, setShowOptions] = useState(false);

  function openOptions() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Cancelar', 'Tirar foto', 'Escolher da galeria'], cancelButtonIndex: 0 },
        (index) => {
          if (index === 1) handleTakePhoto();
          if (index === 2) handlePickGallery();
        }
      );
    } else {
      setShowOptions(true);
    }
  }

async function handleTakePhoto() {
  setShowOptions(false);
  markTrustedSystemTransition();
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') return;
  const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.5 });
  if (!result.canceled) {
    const uri = await saveToAppStorage(result.assets[0].uri, productId);
    onChange(`${uri}?t=${Date.now()}`); // query string força o Image a não usar cache
  }
}

  async function handlePickGallery() {
    setShowOptions(false);
    const uri = await pickFromGallery(productId);
    if (uri)onChange(`${uri}?t=${Date.now()}`);
  }

  return (
    <View style={styles.container}>
      <Pressable
        style={[styles.photoBox, { width: size, height: size, borderRadius: size / 2 }]}
        onPress={openOptions}
      >
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
        ) : (
          <Package color={theme.colors.outline} size={size * 0.4} />
        )}
        <View style={styles.badge}>
          <Camera color={theme.colors.onPrimary} size={14} />
        </View>
      </Pressable>

      <Modal visible={showOptions} transparent animationType="slide" onRequestClose={() => setShowOptions(false)}>
        <Pressable style={styles.overlay} onPress={() => setShowOptions(false)}>
          <Pressable style={styles.sheet} onPress={() => { }}>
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
  photoBox: {
    backgroundColor: theme.colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  badge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: theme.colors.background,
  },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', paddingBottom: theme.spacing.touchTargetMin },
  sheet: { backgroundColor: theme.colors.surfaceContainerLowest, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 },
  optionText: { color: theme.colors.onSurface, fontSize: 15 },
  cancelOption: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  cancelText: { color: theme.colors.onSurfaceVariant, fontSize: 14, fontWeight: '600' },
});