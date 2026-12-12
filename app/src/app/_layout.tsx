import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { Fraunces_400Regular_Italic, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { cor, fonte } from '../components/ui';
import { AvisoAtualizacao } from '../components/AvisoAtualizacao';

export default function Raiz() {
  const [fontesOk, erroFontes] = useFonts({
    Fraunces_400Regular_Italic, Fraunces_600SemiBold, Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold,
  });
  // sem as fontes o app ainda funciona (cai na fonte do sistema); só espera enquanto carregam
  if (!fontesOk && !erroFontes) return <View style={{ flex: 1, backgroundColor: cor.fundo }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: cor.fundo }, headerTintColor: cor.amora, headerShadowVisible: false,
        headerTitleStyle: { color: cor.texto, fontFamily: fonte.display, fontSize: 20 },
        headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: cor.fundo },
      }}>
        <Stack.Screen name="(abas)" options={{ headerShown: false }} />
        <Stack.Screen name="peca/nova" options={{ title: 'Nova peça', presentation: 'modal' }} />
        <Stack.Screen name="peca/[id]" options={{ title: 'Editar peça' }} />
        <Stack.Screen name="look/montar" options={{ title: 'Montar look' }} />
        <Stack.Screen name="look/sugerir" options={{ title: 'Sugestões de look' }} />
        <Stack.Screen name="paleta" options={{ title: 'Minha paleta' }} />
        <Stack.Screen name="look/calendario" options={{ title: 'Calendário de looks' }} />
        <Stack.Screen name="look/paradas" options={{ title: 'Peças paradas' }} />
        <Stack.Screen name="corpo/fotos" options={{ title: 'Fotos para o corpo 3D' }} />
        <Stack.Screen name="corpo/index" options={{ title: 'Meu corpo 3D' }} />
      </Stack>
      <AvisoAtualizacao />
    </GestureHandlerRootView>
  );
}
