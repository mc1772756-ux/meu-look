import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { apagarCorpo, lerCorpo, lerPerfil, type CorpoSalvo } from '../../lib/armazenamento';
import { medidas, type Corpo } from '../../lib/corpo';
import { sugerirBiotipo } from '../../lib/perfil';
import { Corpo3D } from '../../components/Corpo3D';
import { Botao, Vazio, confirmar, cor, s } from '../../components/ui';

export default function MeuCorpo() {
  const { width, height } = useWindowDimensions();
  const [salvo, setSalvo] = useState<CorpoSalvo | null | undefined>(undefined);
  const [biotipo, setBiotipo] = useState<string | undefined>();

  useFocusEffect(useCallback(() => {
    lerCorpo().then(setSalvo);
    lerPerfil().then((p) => setBiotipo(p.biotipo));
  }, []));

  if (salvo === undefined) return <View style={s.tela}><ActivityIndicator color={cor.rosa} style={{ marginTop: 40 }} /></View>;
  if (!salvo) {
    return (
      <View style={s.tela}>
        <Vazio emoji="🧍‍♀️" titulo="Você ainda não tem um corpo 3D" texto="Tire 4 fotos (frente, costas e os dois lados) e eu monto o modelo.">
          <Botao titulo="Começar" onPress={() => router.replace('/corpo/fotos')} />
        </Vazio>
      </View>
    );
  }
  const corpo = salvo.dados as Corpo;
  const m = medidas(corpo);
  const sugestao = m.busto && m.cintura && m.quadril ? sugerirBiotipo(m) : null;
  const lw = Math.min(width, 520) - 32;
  const lh = Math.min(height * 0.6, lw * 1.5);

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, alignItems: 'center' }}>
      <Corpo3D corpo={corpo} largura={lw} altura={lh} />
      <View style={{ width: lw, backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 6, borderWidth: 1, borderColor: cor.linha }}>
        <Text style={s.titulo}>Medidas estimadas</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {([['Busto', m.busto], ['Cintura', m.cintura], ['Quadril', m.quadril]] as const).map(([n, v]) => (
            <View key={n} style={{ alignItems: 'center' }}>
              <Text testID={`medida-${n}`} style={{ fontSize: 22, fontWeight: '800', color: cor.texto }}>{v || '—'}</Text>
              <Text style={{ color: cor.suave, fontSize: 12 }}>{n} (cm)</Text>
            </View>
          ))}
        </View>
        <Text style={{ color: cor.suave, fontSize: 12, textAlign: 'center' }}>
          Altura {salvo.alturaCm} cm. As medidas são aproximadas (±5 cm), calculadas pela silhueta.
        </Text>
        {sugestao && (
          <Text style={{ color: cor.texto, textAlign: 'center', marginTop: 4 }}>
            Biotipo pelas medidas: <Text style={{ fontWeight: '800' }}>{sugestao}</Text>
            {biotipo && biotipo !== sugestao ? ` (no perfil: ${biotipo})` : ''}
          </Text>
        )}
      </View>
      <View style={{ width: lw, gap: 6 }}>
        <Text style={s.titulo}>Fotos usadas</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {salvo.fotos.map((u) => (
            <Image key={u} source={{ uri: u }} style={{ flex: 1, aspectRatio: 0.6, borderRadius: 10, backgroundColor: cor.nude }} resizeMode="cover" />
          ))}
        </View>
      </View>
      <View style={{ width: lw, gap: 8 }}>
        <Botao titulo="Refazer com novas fotos" tipo="secundario" onPress={() => router.push('/corpo/fotos')} />
        <Botao tipo="texto" titulo="Apagar corpo 3D e fotos" onPress={() => confirmar('Apagar o corpo 3D e as 4 fotos?', async () => {
          await apagarCorpo(); setSalvo(null);
        })} />
      </View>
    </ScrollView>
  );
}
