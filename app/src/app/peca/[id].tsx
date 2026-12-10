import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { apagarPeca, atualizarPeca, listarPecas, type Peca } from '../../lib/armazenamento';
import { CORES, GRUPOS, TIPOS, type Grupo } from '../../lib/guardaRoupa';
import { avaliarCaimento, tamanhoSugerido, tamanhoValido, type MedidasCorpo } from '../../lib/caimento';
import { medidasDaUsuaria, temMedidas } from '../../lib/medidasUsuaria';
import { CamposTamanho, lerMedidasPeca, medidasParaCampos } from '../../components/CamposTamanho';
import { AvisoCaimento } from '../../components/AvisoCaimento';
import { Aviso, Botao, Chip, Secao, confirmar, cor, s } from '../../components/ui';

/** Editar uma peça já guardada: gaveta, tipo, cores, nome, tamanho e medidas. */
export default function EditarPeca() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [peca, setPeca] = useState<Peca | null | undefined>(undefined);
  const [categoria, setCategoria] = useState<Grupo>('Parte de cima');
  const [tipo, setTipo] = useState<string | undefined>();
  const [cores, setCores] = useState<string[]>([]);
  const [nome, setNome] = useState('');
  const [tamanho, setTamanho] = useState<string | undefined>();
  const [medidas, setMedidas] = useState<Record<string, string>>({});
  const [corpo, setCorpo] = useState<MedidasCorpo>({});
  const [erro, setErro] = useState('');

  useEffect(() => {
    (async () => {
      const p = (await listarPecas()).find((x) => x.id === id) ?? null;
      setPeca(p);
      if (p) {
        setCategoria(p.categoria); setTipo(p.tipo); setCores(p.cores ?? []); setNome(p.nome ?? '');
        setTamanho(p.tamanho); setMedidas(medidasParaCampos(p.medidas));
      }
      setCorpo(await medidasDaUsuaria());
    })();
  }, [id]);

  if (peca === undefined) return <View style={s.tela}><ActivityIndicator color={cor.amora} style={{ marginTop: 40 }} /></View>;
  if (!peca) return <View style={s.tela}><Text style={[s.vazioTexto, { marginTop: 40 }]}>Esta peça não existe mais.</Text></View>;

  const rascunho = {
    categoria, tipo, tamanho: tamanhoValido(categoria, tamanho),
    medidas: categoria === 'Calçados' || categoria === 'Acessórios' ? undefined : lerMedidasPeca(medidas),
  };
  const caimento = avaliarCaimento(rascunho, corpo);
  const sugerido = tamanhoSugerido(corpo);

  async function salvar() {
    try {
      await atualizarPeca(peca!.id, { ...rascunho, cores: cores.length ? cores : undefined, nome: nome.trim() || undefined });
      router.back();
    } catch (e) { setErro((e as Error).message); }
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ height: 220, backgroundColor: cor.nude, borderRadius: 20, padding: 12 }}>
        <Image source={{ uri: peca.uri }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={peca.nome || peca.tipo || peca.categoria} />
      </View>

      <View style={{ gap: 8 }}>
        <Secao>Gaveta</Secao>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GRUPOS.map((g) => <Chip key={g} titulo={g} ativo={categoria === g} onPress={() => { setCategoria(g); setTipo(undefined); }} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Secao>Tipo</Secao>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {TIPOS[categoria].map((t) => <Chip key={t} titulo={t} ativo={tipo === t} onPress={() => setTipo((x) => (x === t ? undefined : t))} />)}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Secao>Cor · pode marcar mais de uma</Secao>
        <Text style={s.legenda}>A primeira marcada é a cor principal, usada para combinar.</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {CORES.map((c) => <Chip key={c.nome} titulo={c.nome} ativo={cores.includes(c.nome)}
            onPress={() => setCores((v) => (v.includes(c.nome) ? v.filter((x) => x !== c.nome) : [...v, c.nome]))} />)}
        </View>
      </View>

      <CamposTamanho grupo={categoria} tamanho={tamanho} setTamanho={setTamanho} medidas={medidas} setMedidas={setMedidas} />
      {categoria !== 'Acessórios' && (
        temMedidas(corpo)
          ? <AvisoCaimento caimento={caimento} extra={categoria !== 'Calçados' && sugerido ? `Pelas suas medidas, seu tamanho é por volta de ${sugerido}.` : undefined} />
          : <Text style={s.legenda}>Para saber se a peça serve, preencha suas medidas no Perfil ou crie o corpo 3D.</Text>
      )}

      <TextInput placeholder="Nome (opcional), ex.: vestido floral" placeholderTextColor={cor.suave}
        value={nome} onChangeText={setNome} maxLength={40} accessibilityLabel="Nome da peça (opcional)" style={s.campo} />

      <Aviso tipo="erro" texto={erro} />
      <Botao titulo="Salvar alterações" onPress={salvar} testID="salvar-edicao" />
      <Botao tipo="texto" icone="lixeira" titulo="Apagar peça" onPress={() => confirmar('Apagar esta peça do guarda-roupa?', async () => {
        await apagarPeca(peca.id); router.back();
      })} />
    </ScrollView>
  );
}
