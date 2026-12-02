import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const MAX_BASE64_LENGTH = 800_000;

function toDataUri(asset: ImagePicker.ImagePickerAsset): string | null {
  const raw = asset.base64;
  if (!raw) return null;
  const uri = `data:image/jpeg;base64,${raw}`;
  if (uri.length > MAX_BASE64_LENGTH) {
    Alert.alert(
      'Imagen demasiado grande',
      'Elige una foto más pequeña o recórtala antes de subirla.'
    );
    return null;
  }
  return uri;
}

async function launch(
  fn: () => Promise<ImagePicker.ImagePickerResult>
): Promise<string | null> {
  const result = await fn();
  if (result.canceled || !result.assets[0]) return null;
  return toDataUri(result.assets[0]);
}

export async function pickPaymentProofFromGallery(): Promise<string | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permisos necesarios', 'Necesitamos acceso a tu galería para subir el comprobante.');
    return null;
  }
  return launch(() =>
    ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.4,
      base64: true,
    })
  );
}

export async function pickPaymentProofFromCamera(): Promise<string | null> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permisos necesarios', 'Necesitamos acceso a la cámara para fotografiar el comprobante.');
    return null;
  }
  return launch(() =>
    ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.4,
      base64: true,
    })
  );
}
