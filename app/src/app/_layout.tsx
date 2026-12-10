import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { cor } from '../components/ui';

export default function Raiz() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: cor.fundo }, headerTintColor: cor.rosa,
        headerTitleStyle: { color: cor.texto, fontWeight: '700' }, contentStyle: { backgroundColor: cor.fundo },
      }}>
        <Stack.Screen name="(abas)" options={{ headerShown: false }} />
        <Stack.Screen name="peca/nova" options={{ title: 'Nova peça', presentation: 'modal' }} />
        <Stack.Screen name="corpo/fotos" options={{ title: 'Fotos para o corpo 3D' }} />
        <Stack.Screen name="corpo/index" options={{ title: 'Meu corpo 3D' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
