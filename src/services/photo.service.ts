import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

const photosDir = new Directory(Paths.document, 'products');

async function ensureDir() {
  if (!photosDir.exists) {
    photosDir.create({ intermediates: true });
  }
}

async function saveToAppStorage(tempUri: string, productId: string): Promise<string> {
  await ensureDir();
  const sourceFile = new File(tempUri);
  const destFile = new File(photosDir, `${productId}.jpg`);
  sourceFile.copy(destFile);
  return destFile.uri;
}

// Pede a foto por câmera. Qualidade reduzida (0.5) — telemóveis de gama
// baixa e pouco espaço de armazenamento são a realidade deste público,
// não precisamos de foto em alta resolução para um catálogo de produto.
export async function takePhoto(productId: string): Promise<string | null> {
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