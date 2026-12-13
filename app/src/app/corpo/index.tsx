import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { apagarCorpo, apagarFotosDoCorpo, lerCorpo, lerPerfil, type CorpoSalvo } from '../../lib/armazenamento';
import { medidas, type Corpo } from '../../lib/corpo';
import { cabeloDoPerfil, peleDoPerfil } from '../../lib/aparencia';
import { doCorpo } from '../../lib/poseAvatar';
import { sugerirBiotipo } from '../../lib/perfil';
import { Corpo3D } from '../../components/Corpo3D';
import { AvatarRealista } from '../../components/AvatarRealista';
import { AVATAR_REALISTA_DISPONIVEL } from '../../components/CenaGLB';
import { TONS_PELE } from '../../lib/aparencia';
import { Botao, Chip, Cartao, Secao, Vazio, confirmar, cor, s } from '../../components/ui';

export default function MeuCorpo() {
  const { width, height } = useWindowDimensions();
  const [salvo, setSalvo] = useState<CorpoSalvo | null | undefined>(undefined);
  const [biotipo, setBiotipo] = useState<string | undefined>();
  const [aparencia, setAparencia] = useState<{ pele?: number[]; cabelo?: number[] }>({});
  const [verFotos, setVerFotos] = useState(false);
  const [realista, setRealista] = useState(AVATAR_REALISTA_DISPONIVEL);
  const [peso, setPeso] = useState<number | undefined>();
  const [digitadas, setDigitadas] = useState<{ busto?: number; cintura?: number; quadril?: number; pescoco?: number; ombros?: number; tom?: number }>({});

  useFocusEffect(useCallback(() => {
    lerCorpo().then(setSalvo);
    lerPerfil().then((p) => { setDigitadas({ busto: p.busto, cintura: p.cintura, quadril: p.quadril, pescoco: p.pescoco, ombros: p.ombros, tom: p.tomPele }); setBiotipo(p.biotipo); setPeso(p.peso); setAparencia({ pele: peleDoPerfil(p), cabelo: cabeloDoPerfil(p) }); });
  }, []));

  if (salvo === undefined) return <View style={s.tela}><ActivityIndicator color={cor.rosa} style={{ marginTop: 40 }} /></View>;
  if (!salvo) {
    return (
      <View style={s.tela}>
        <Vazio icone="corpo" titulo="Você ainda não tem um corpo 3D" texto="Com 4 a 8 fotos suas eu monto o seu avatar uma vez só, e todas as provas de roupa usam ele.">
          <Botao titulo="Começar" onPress={() => router.replace('/corpo/fotos')} />
        </Vazio>
      </View>
    );
  }
  const corpo = salvo.dados as Corpo;
  const m = medidas(corpo);
  const sugestao = m.busto && m.cintura && m.quadril ? sugerirBiotipo(m) : null;
  const temDigitadas = !!(digitadas.busto && digitadas.cintura && digitadas.quadril);
  const lw = Math.min(width, 520) - 32;
  const lh = Math.min(height * 0.6, lw * 1.5);

  return (
    <ScrollView style={s.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, alignItems: 'center' }}>
      {realista ? (
        <AvatarRealista largura={lw} altura={lh} alturaCm={salvo.alturaCm}
          medidas={{ busto: digitadas.busto ?? m.busto, cintura: digitadas.cintura ?? m.cintura, quadril: digitadas.quadril ?? m.quadril, pescoco: digitadas.pescoco, ombros: digitadas.ombros }}
          peleRgb={typeof digitadas.tom === 'number' ? TONS_PELE[digitadas.tom]?.rgb : undefined} tomIndice={digitadas.tom} cabeloRgb={aparencia.cabelo} peso={peso} doCorpo={doCorpo(corpo)}
          aoFalhar={() => setRealista(false)} />
      ) : (
        <Corpo3D corpo={corpo} largura={lw} altura={lh} pele={aparencia.pele} cabelo={aparencia.cabelo} />
      )}
      {realista && (
        <Text style={[s.legenda, { textAlign: 'center', width: lw }]} testID="creditos-avatar">
          Modelo 3D “Reom” (CC BY 4.0): malha de ComplexAce; formas e texturas de Hope; via CharMorph-db. Cabelo e sobrancelha: MakeHuman (CC0).
        </Text>
      )}
      {AVATAR_REALISTA_DISPONIVEL && !realista && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={s.legenda}>Não foi possível abrir o avatar realista (sem WebGL ou sem rede): usando o simples.</Text>
          <Chip titulo="Tentar o realista" ativo={false} onPress={() => setRealista(true)} testID="avatar-realista-chip" />
        </View>
      )}
      <Cartao style={{ width: lw, gap: 10 }}>
        <Secao>{temDigitadas ? 'Medidas no avatar' : 'Medidas estimadas'}</Secao>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {([['Busto', digitadas.busto ?? m.busto], ['Cintura', digitadas.cintura ?? m.cintura], ['Quadril', digitadas.quadril ?? m.quadril]] as const).map(([n, v]) => (
            <View key={n} style={{ alignItems: 'center' }}>
              <Text testID={`medida-${n}`} style={[s.display, { fontSize: 30, lineHeight: 36 }]}>{v || '—'}</Text>
              <Text style={s.legenda}>{n} (cm)</Text>
            </View>
          ))}
        </View>
        {!temDigitadas && (
          <>
            <Text style={[s.corpo, { textAlign: 'center' }]}>As medidas pela silhueta podem sair infladas (roupa, postura). O avatar fica mais fiel com as suas medidas de fita.</Text>
            <Botao tipo="secundario" titulo="Digitar minhas medidas" onPress={() => router.navigate('/perfil')} testID="digitar-medidas" />
          </>
        )}
        <Text style={[s.legenda, { textAlign: 'center' }]}>
          Altura {salvo.alturaCm} cm. {temDigitadas ? 'Medidas digitadas por você (valem mais que as da silhueta).' : `Medidas pela silhueta, com erro de até ${(salvo.diagonais ?? 0) >= 4 ? '3' : '5'} cm.${(salvo.diagonais ?? 0) < 4 ? ' Com as 4 diagonais ficam mais precisas.' : ''}`}
        </Text>
        {!!corpo.ajustePeso && Math.abs(corpo.ajustePeso - 1) > 0.005 && (
          <Text style={[s.legenda, { textAlign: 'center' }]}>
            Profundidade do corpo ajustada em {corpo.ajustePeso > 1 ? '+' : '−'}{Math.round(Math.abs(corpo.ajustePeso - 1) * 100)}% pelo seu peso.
          </Text>
        )}
        {sugestao && (
          <Text style={[s.corpo, { textAlign: 'center', marginTop: 4 }]}>
            Biotipo pelas medidas: <Text style={{ fontFamily: 'Manrope_700Bold', color: cor.amora }}>{sugestao}</Text>
            {biotipo && biotipo !== sugestao ? ` (no perfil: ${biotipo})` : ''}
          </Text>
        )}
      </Cartao>
      <Cartao style={{ width: lw, gap: 8 }}>
        <Secao>Suas fotos</Secao>
        <Text style={s.legenda}>
          {salvo.fotos.length
            ? `${salvo.fotos.length} fotos guardadas só neste celular, escondidas. Elas não são usadas nas provas, só servem para refazer o avatar.`
            : `As fotos foram apagadas. O avatar (feito com ${salvo.qtdFotos ?? 4} fotos) continua aqui.`}
        </Text>
        {salvo.fotos.length > 0 && (
          <>
            <Botao tipo="texto" titulo={verFotos ? 'Esconder fotos' : 'Mostrar fotos'} onPress={() => setVerFotos((v) => !v)} testID="ver-fotos" />
            {verFotos && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {salvo.fotos.map((u) => (
                  <Image key={u} source={{ uri: u }} style={{ width: (lw - 32 - 24) / 4, aspectRatio: 0.6, borderRadius: 10, backgroundColor: cor.nude }} resizeMode="cover" />
                ))}
              </View>
            )}
            <Botao tipo="texto" titulo="Apagar só as fotos (manter o avatar)" onPress={() => confirmar('Apagar as fotos? O avatar e as medidas continuam.', async () => {
              await apagarFotosDoCorpo(); setVerFotos(false); setSalvo(await lerCorpo());
            })} testID="apagar-fotos" />
          </>
        )}
      </Cartao>
      <View style={{ width: lw, gap: 8 }}>
        <Botao titulo="Provar roupas no avatar" icone="cabide" onPress={() => router.navigate('/')} testID="provar-3d" />
        <Botao titulo="Refazer com novas fotos" tipo="secundario" onPress={() => router.push('/corpo/fotos')} />
        <Botao tipo="texto" titulo="Apagar avatar e fotos" onPress={() => confirmar('Apagar o avatar 3D e todas as fotos?', async () => {
          await apagarCorpo(); setSalvo(null);
        })} />
      </View>
    </ScrollView>
  );
}
