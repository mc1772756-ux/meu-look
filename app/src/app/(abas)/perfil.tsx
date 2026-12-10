import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { lerCorpo, lerPerfil, salvarPerfil, type Perfil } from '../../lib/armazenamento';
import { BIOTIPOS, lerAltura, lerNumero, sugerirBiotipo, validarPerfil, type Erros } from '../../lib/perfil';
import { medidas, type Corpo } from '../../lib/corpo';
import { Aviso, Botao, Cartao, Icone, Secao, cor, s } from '../../components/ui';

const campo = s.campo;

export default function PerfilTela() {
  const [peso, setPeso] = useState('');
  const [altura, setAltura] = useState('');
  const [idade, setIdade] = useState('');
  const [cidade, setCidade] = useState('');
  const [biotipo, setBiotipo] = useState<string | undefined>();
  const [erros, setErros] = useState<Erros>({});
  const [aviso, setAviso] = useState('');
  const [corpo, setCorpo] = useState<Corpo | null>(null);

  useFocusEffect(useCallback(() => {
    (async () => {
      const p = await lerPerfil();
      setPeso(p.peso ? String(p.peso).replace('.', ',') : '');
      setAltura(p.altura ? String(p.altura) : '');
      setIdade(p.idade ? String(p.idade) : '');
      setCidade(p.cidade ?? '');
      setBiotipo(p.biotipo);
      const c = await lerCorpo();
      setCorpo(c ? (c.dados as Corpo) : null);
    })();
  }, []));

  const m = corpo ? medidas(corpo) : null;
  const sugestao = m && m.busto && m.cintura && m.quadril ? sugerirBiotipo(m) : null;

  async function salvar() {
    setAviso('');
    const p = lerNumero(peso), a = lerAltura(altura), i = lerNumero(idade);
    const novo: Perfil = {
      peso: p ?? undefined, altura: a ?? undefined, idade: i ?? undefined, cidade: cidade.trim() || undefined, biotipo,
    };
    const e: Erros = { ...validarPerfil(novo) };
    if (p === null) e.peso = 'Digite só números, ex.: 62,5';
    if (a === null) e.altura = 'Digite só números, ex.: 165';
    if (i === null) e.idade = 'Digite só números, ex.: 34';
    setErros(e);
    if (Object.keys(e).length) return;
    await salvarPerfil(novo);
    setAviso('Perfil salvo');
  }

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Peso (kg)</Text>
          <TextInput testID="peso" accessibilityLabel="Peso em quilos" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="ex.: 62,5"
            placeholderTextColor={cor.suave} style={campo} maxLength={6} />
          {!!erros.peso && <Text accessibilityLiveRegion="polite" style={s.erro}>{erros.peso}</Text>}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.titulo}>Altura (cm)</Text>
          <TextInput testID="altura" accessibilityLabel="Altura em centímetros" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" placeholder="ex.: 165"
            placeholderTextColor={cor.suave} style={campo} maxLength={5} />
          {!!erros.altura && <Text accessibilityLiveRegion="polite" style={s.erro}>{erros.altura}</Text>}
        </View>
        <View style={{ flex: 0.8, gap: 6 }}>
          <Text style={s.titulo}>Idade</Text>
          <TextInput testID="idade" accessibilityLabel="Idade em anos" value={idade} onChangeText={setIdade} keyboardType="number-pad" placeholder="ex.: 34"
            placeholderTextColor={cor.suave} style={campo} maxLength={3} />
          {!!erros.idade && <Text accessibilityLiveRegion="polite" style={s.erro}>{erros.idade}</Text>}
        </View>
      </View>
      <Text style={[s.legenda, { marginTop: -10 }]}>Peso, altura e idade deixam o avatar 3D mais fiel ao seu corpo.</Text>

      <View style={{ gap: 6 }}>
        <Text style={s.titulo}>Cidade onde mora</Text>
        <TextInput testID="cidade" accessibilityLabel="Cidade onde mora" value={cidade} onChangeText={setCidade} placeholder="ex.: Belo Horizonte, MG"
          placeholderTextColor={cor.suave} style={campo} maxLength={60} autoComplete="postal-address-locality" />
        {!!erros.cidade && <Text accessibilityLiveRegion="polite" style={s.erro}>{erros.cidade}</Text>}
      </View>

      <View style={{ gap: 8 }}>
        <Secao>Biotipo</Secao>
        {BIOTIPOS.map((b) => {
          const ativo = biotipo === b.nome;
          return (
            <Pressable key={b.nome} accessibilityRole="radio" accessibilityState={{ selected: ativo }}
              onPress={() => setBiotipo(ativo ? undefined : b.nome)}
              style={{ padding: 14, minHeight: 56, borderRadius: 16, borderWidth: ativo ? 2 : 1, borderColor: ativo ? cor.amora : cor.contorno, backgroundColor: ativo ? cor.amoraClaro : cor.cartao, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: ativo ? cor.amora : cor.contorno, alignItems: 'center', justifyContent: 'center' }}>
                {ativo && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cor.amora }} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.corpoForte}>
                  {b.nome}{sugestao === b.nome ? <Text style={{ color: cor.terracota }}>  · sugerido pelo seu corpo 3D</Text> : null}
                </Text>
                <Text style={[s.legenda, { marginTop: 2 }]}>{b.desc}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Aviso texto={aviso} />
      <Botao titulo="Salvar perfil" onPress={salvar} testID="salvar-perfil" />

      <Cartao style={{ gap: 10, marginTop: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icone nome="corpo" tamanho={26} cor={cor.amora} />
          <Text accessibilityRole="header" style={s.display}>Corpo 3D</Text>
        </View>
        {corpo && m ? (
          <>
            <Text style={s.legenda}>
              Medidas estimadas: busto {m.busto} cm · cintura {m.cintura} cm · quadril {m.quadril} cm
            </Text>
            <Botao titulo="Ver meu corpo 3D" onPress={() => router.push('/corpo')} testID="ver-corpo" />
            <Botao tipo="texto" titulo="Refazer com novas fotos" onPress={() => router.push('/corpo/fotos')} />
          </>
        ) : (
          <>
            <Text style={s.legenda}>
              Com 4 a 8 fotos suas eu monto o seu avatar 3D uma vez só e estimo suas medidas. As fotos ficam só no celular.
            </Text>
            <Botao titulo="Criar meu corpo 3D" onPress={() => router.push('/corpo/fotos')} testID="criar-corpo" />
          </>
        )}
      </Cartao>
    </ScrollView>
  );
}
