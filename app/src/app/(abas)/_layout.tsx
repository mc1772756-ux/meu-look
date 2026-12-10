import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { cor } from '../../components/ui';

const icone = (e: string) => ({ focused }: { focused: boolean }) =>
  <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{e}</Text>;

export default function Abas() {
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: cor.rosa, tabBarInactiveTintColor: cor.suave,
      tabBarStyle: { backgroundColor: '#fff', borderTopColor: cor.linha },
      headerStyle: { backgroundColor: cor.fundo }, headerShadowVisible: false,
      headerTitleStyle: { color: cor.texto, fontWeight: '800', fontSize: 22 },
      sceneStyle: { backgroundColor: cor.fundo },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Provador', tabBarIcon: icone('🪞') }} />
      <Tabs.Screen name="armario" options={{ title: 'Guarda-roupa', tabBarIcon: icone('👗') }} />
      <Tabs.Screen name="looks" options={{ title: 'Looks', tabBarIcon: icone('✨') }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarIcon: icone('🙋‍♀️') }} />
    </Tabs>
  );
}
