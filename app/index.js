import { Platform } from 'react-native';

// Na web o Skia precisa carregar o CanvasKit (wasm) antes do app.
if (Platform.OS === 'web') {
  const { LoadSkiaWeb } = require('@shopify/react-native-skia/lib/module/web');
  // EXPO_BASE_URL vem de experiments.baseUrl (ex.: /meu-look no GitHub Pages); vazio no dev local.
  const base = process.env.EXPO_BASE_URL ?? '';
  LoadSkiaWeb({ locateFile: (f) => `${base}/${f}` }).then(() => require('expo-router/entry'));
} else {
  require('expo-router/entry');
}
