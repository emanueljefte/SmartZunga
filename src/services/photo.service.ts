import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { markTrustedSystemTransition } from './security.service';

const photosDir = new Directory(Paths.document, 'products');

async function ensureDir() {
  if (!photosDir.exists) {
    photosDir.create({ intermediates: true });
  }
}

export async function saveToAppStorage(tempUri: string, productId: string): Promise<string> {
  await ensureDir();
  const destFile = new File(photosDir, `${productId}.jpg`);

  if (destFile.exists) {
    destFile.delete(); // apaga a foto antiga antes de gravar a nova
  }
  
  const sourceFile = new File(tempUri);
  sourceFile.copy(destFile);
  return destFile.uri;
}

// Pede a foto por câmera. Qualidade reduzida (0.5) — telemóveis de gama
// baixa e pouco espaço de armazenamento são a realidade deste público,
// não precisamos de foto em alta resolução para um catálogo de produto.
export async function takePhoto(productId: string): Promise<string | null> {
  markTrustedSystemTransition();
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') return null;

  const result = await ImagePicker.launchCameraAsync({
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.5,
  });

  if (result.canceled) return null;
  return saveToAppStorage(result.assets[0].uri, productId);
}

export async function pickFromGallery(productId: string): Promise<string | null> {
  markTrustedSystemTransition();
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.5,
  });

  if (result.canceled) return null;
  return saveToAppStorage(result.assets[0].uri, productId);
}

export async function deletePhoto(uri: string | null) {
  if (!uri) return;
  const file = new File(uri);
  if (file.exists) file.delete();
}