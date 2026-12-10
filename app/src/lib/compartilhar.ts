import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';

export async function compartilhar(uri: string): Promise<void> {
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.href = uri; a.download = 'meu-look.png';
    a.click();
    return;
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png' });
}
