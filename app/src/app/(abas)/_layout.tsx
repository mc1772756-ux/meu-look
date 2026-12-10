import { Tabs } from 'expo-router';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, cor, fonte, type NomeIcone } from '../../components/ui';

// ícone com uma "pílula" atrás quando a aba está ativa
const icone = (nome: NomeIcone) => ({ focused }: { focused: boolean }) => (
  <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
    backgroundColor: focused ? cor.amoraClaro : 'transparent' }}>
    <Icone nome={nome} tamanho={22} cor={focused ? cor.amora : cor.suave} traco={focused ? 2 : 1.75} />
  </View>
);

/** Marca "meu look" no topo do Provador. */
function Marca() {
  return (
    <Text accessibilityRole="header" accessibilityLabel="meu look, provador 3D" style={{ fontSize: 28, color: cor.texto }}>
      <Text style={{ fontFamily: fonte.displayItalico }}>meu </Text>
      <Text style={{ fontFamily: fonte.display, color: cor.amora }}>look</Text>
    </Text>
  );
}

export default function Abas() {
  // altura fixa precisa somar a área segura de baixo (barra de início do iPhone)
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: cor.amora, tabBarInactiveTintColor: cor.suave,
      tabBarStyle: { backgroundColor: cor.cartao, borderTopColor: cor.linha, height: 68 + bottom, paddingTop: 6, paddingBottom: bottom + 6 },
      tabBarLabelStyle: { fontFamily: fonte.medio, fontSize: 12, marginTop: 2 },
      headerStyle: { backgroundColor: cor.fundo }, headerShadowVisible: false,
      headerTitleAlign: 'left',
      headerTitleStyle: { color: cor.texto, fontFamily: fonte.display, fontSize: 28 },
      sceneStyle: { backgroundColor: cor.fundo },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Provador', headerTitle: () => <Marca />, tabBarIcon: icone('espelho') }} />
      <Tabs.Screen name="armario" options={{ title: 'Guarda-roupa', tabBarIcon: icone('cabide') }} />
      <Tabs.Screen name="looks" options={{ title: 'Looks', tabBarIcon: icone('brilho') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('pessoa') }} />
    </Tabs>
  );
}
