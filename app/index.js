import { Platform } from 'react-native';

// Na web o Skia precisa carregar o CanvasKit (wasm) antes do app.
if (Platform.OS === 'web') {
  const { LoadSkiaWeb } = require('@shopify/react-native-skia/lib/module/web');
  LoadSkiaWeb({ locateFile: (f) => `/${f}` }).then(() => require('expo-router/entry'));
} else {
  require('expo-router/entry');
}
