import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Skia } from '@shopify/react-native-skia';
import { lerCorpo, lerPerfil, listarPecas, type CorpoSalvo, type Peca } from '../../lib/armazenamento';
import { cabeloDoPerfil, peleDoPerfil } from '../../lib/aparencia';
import type { Corpo } from '../../lib/corpo';
import { CORES, GRUPOS } from '../../lib/guardaRoupa';
import { lerPixels, reduzir } from '../../lib/imagem';
import { vestivel, type PecaVestir } from '../../lib/vestir';
import { Corpo3D } from '../../components/Corpo3D';
import { Aviso, Botao, Secao, Vazio, cor, s } from '../../components/ui';

const hexParaRgb = (h: string): [number, number, number] =>
  [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Cor da peça pelo nome salvo (primeira cor); estampada ou sem cor = cinza, a foto corrige. */
function corDaPeca(p: Peca): [number, number, number] {
  const c = CORES.find((x) => x.nome === p.cores?.[0]);
  return c && c.hex.startsWith('#') ? hexParaRgb(c.hex) : [150, 150, 150];
}

/** Foto da peça reduzida (128 px) para colorir a roupa no 3D. Se falhar, fica só a cor. */
async function texturaDa(p: Peca): Promise<PecaVestir['textura']> {
  try {
    const img = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(p.uri));
    if (!img) return undefined;
    const b = lerPixels(reduzir(img, 128).img);
    return { px: b.px, w: b.w, h: b.h };
  } catch { return undefined; }
}

/** Prova no avatar 3D: escolha as peças do guarda-roupa e veja no seu corpo, em qualquer pose. */
export default function ProvarNo3D() {
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ vestir?: string | string[] }>();
  const pedido = Array.isArray(params.vestir) ? params.vestir.join(',') : params.vestir ?? '';
  const [salvo, setSalvo] = useState<CorpoSalvo | null | undefined>(undefined);
  const [aparencia, setAparencia] = useState<{ pele?: number[]; cabelo?: number[] }>({});
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [vestindo, setVestindo] = useState<PecaVestir[]>([]);
  const [carregando, setCarregando] = useState(false);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [c, ps, perfil] = await Promise.all([lerCorpo(), listarPecas(), lerPerfil()]);
      setAparencia({ pele: peleDoPerfil(perfil), cabelo: cabeloDoPerfil(perfil) });
      setSalvo(c); setPecas(ps);
      // Looks (e outras telas) abrem esta tela com ?vestir=id1,id2
      const pedidas = pedido.split(',').filter((id) => ps.some((p) => p.id === id));
      if (pedidas.length) setSel(pedidas);
    })();
  }, [pedido]));

  // uma peça por papel: trocar a blusa tira a blusa anterior (casaco e calçado têm papel próprio)
  function alternar(p: Peca) {
    setSel((v) => {
      if (v.includes(p.id)) return v.filter((id) => id !== p.id);
      const papel = (q: Peca) => (q.categoria === 'Peça inteira' ? 'Parte de cima' : q.categoria);
      const conflita = (q: Peca) => papel(q) === papel(p) || (p.categoria === 'Peça inteira' && q.categoria === 'Parte de baixo')
        || (q.categoria === 'Peça inteira' && p.categoria === 'Parte de baixo');
      return [...v.filter((id) => { const q = pecas.find((x) => x.id === id); return !q || q.categoria === 'Acessórios' || !conflita(q); }), p.id];
    });
  }

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCarregando(true);
      const escolhidas = sel.map((id) => pecas.find((p) => p.id === id)).filter(Boolean) as Peca[];
      const lista: PecaVestir[] = [];
      for (const p of escolhidas) lista.push({ id: p.id, categoria: p.categoria, tipo: p.tipo, cor: corDaPeca(p), textura: await texturaDa(p) });
      if (vivo) { setVestindo(lista); setCarregando(false); }
    })();
    return () => { vivo = false; };
  }, [sel, pecas]);

  const vestiveis = useMemo(() => pecas.filter((p) => vestivel(p) && !(p.tipo === 'Relógio' && !(salvo?.dados as Corpo | undefined)?.bracos?.length)), [pecas, salvo]);
  const semMolde = vestindo.filter((p) => !vestivel(p));

  if (salvo === undefined) return <View style={s.tela}><ActivityIndicator color={cor.rosa} style={{ marginTop: 40 }} /></View>;
  if (!salvo) {
    return (
      <View style={s.tela}>
        <Vazio icone="corpo" titulo="Primeiro, o seu avatar" texto="Para provar no 3D eu preciso montar o seu avatar uma vez, com 4 a 8 fotos.">
          <Botao titulo="Criar meu avatar" onPress={() => router.replace('/corpo/fotos')} />
        </Vazio>
      </View>
    );
  }
  const lw = Math.min(width, 520) - 32;
  const lh = Math.min(height * 0.58, lw * 1.5);

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, alignItems: 'center' }}>
      <Corpo3D corpo={salvo.dados as Corpo} largura={lw} altura={lh} pecas={vestindo} pele={aparencia.pele} cabelo={aparencia.cabelo} />
      {carregando && <ActivityIndicator color={cor.rosa} />}
      {semMolde.length > 0 && <Aviso tipo="erro" texto={`${semMolde.map((p) => p.tipo ?? p.categoria).join(', ')}: ainda não aparece no 3D.`} />}
      <View style={{ width: lw, gap: 10 }}>
        <Secao>Escolha as peças</Secao>
        {!vestiveis.length && <Text style={s.legenda}>Seu guarda-roupa ainda não tem roupas. Cadastre peças no Armário.</Text>}
        {GRUPOS.map((g) => {
          const doGrupo = vestiveis.filter((p) => p.categoria === g);
          if (!doGrupo.length) return null;
          return (
            <View key={g} style={{ gap: 6 }}>
              <Text style={s.corpoForte}>{g}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {doGrupo.map((p) => {
                  const ativo = sel.includes(p.id);
                  return (
                    <Pressable key={p.id} testID={`vestir-${p.id}`} onPress={() => alternar(p)} accessibilityRole="checkbox"
                      accessibilityState={{ checked: ativo }} accessibilityLabel={p.nome ?? p.tipo ?? g}
                      style={{ width: 76, height: 92, borderRadius: 12, backgroundColor: cor.nude, borderWidth: 2, borderColor: ativo ? cor.amora : 'transparent', padding: 4 }}>
                      <Image source={{ uri: p.uri }} style={{ flex: 1 }} resizeMode="contain" />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          );
        })}
        <Text style={s.legenda}>A roupa segue o formato do seu avatar com uma folga típica de cada tipo. A cor e a estampa vêm da foto da peça.</Text>
      </View>
    </ScrollView>
  );
}
