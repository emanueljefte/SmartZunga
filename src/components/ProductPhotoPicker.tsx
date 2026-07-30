import { COLORS } from '@/src/constants/colors';
import { pickFromGallery, takePhoto } from '@/src/services/photo.service';
import { Camera, Image as ImageIcon, Package } from 'lucide-react-native';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  productId: string;
  photoUri: string | null;
  onChange: (uri: string | null) => void;
  size?: number;
};

export function ProductPhotoPicker({ productId, photoUri, onChange, size = 96 }: Props) {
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
    const uri = await takePhoto(productId);
    if (uri) onChange(uri);
    else Alert.alert('Permissão necessária', 'Ativa o acesso à câmera nas definições do telemóvel.');
  }

  async function handlePickGallery() {
    setShowOptions(false);
    const uri = await pickFromGallery(productId);
    if (uri) onChange(uri);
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
          <Package color={COLORS.textMuted} size={size * 0.4} />
        )}
        <View style={styles.badge}>
          <Camera color="#FFFFFF" size={14} />
        </View>
      </Pressable>

      <Modal visible={showOptions} transparent animationType="slide">
        <Pressable style={styles.overlay} onPress={() => setShowOptions(false)}>
          <View style={styles.sheet}>
            <Pressable style={styles.option} onPress={handleTakePhoto}>
              <Camera color="#FFFFFF" size={20} />
              <Text style={styles.optionText}>Tirar foto</Text>
            </Pressable>
            <Pressable style={styles.option} onPress={handlePickGallery}>
              <ImageIcon color="#FFFFFF" size={20} />
              <Text style={styles.optionText}>Escolher da galeria</Text>
            </Pressable>
            <Pressable style={styles.cancelOption} onPress={() => setShowOptions(false)}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  photoBox: {
    backgroundColor: COLORS.surface,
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
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.background,
  },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 },
  optionText: { color: '#FFFFFF', fontSize: 15 },
  cancelOption: { paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  cancelText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
});