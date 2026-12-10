import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Canvas, Vertices } from '@shopify/react-native-skia';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { gerarMalha, projetar, type Corpo } from '../lib/corpo';
import { Chip, cor } from './ui';

/** Corpo 3D girável: arraste para os lados para girar, para cima/baixo para inclinar. */
export function Corpo3D({ corpo, largura, altura }: { corpo: Corpo; largura: number; altura: number }) {
  const malha = useMemo(() => gerarMalha(corpo), [corpo]);
  const [giro, setGiro] = useState(0.5);
  const [incl, setIncl] = useState(0.08);
  const [girando, setGirando] = useState(false);
  const ini = useRef({ g: 0, i: 0 });

  useEffect(() => {
    if (!girando) return;
    let id = 0, antes = 0;
    const passo = (t: number) => {
      if (antes) setGiro((g) => g + ((t - antes) / 1000) * 0.9);
      antes = t;
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [girando]);

  const pan = usePanGesture({
    runOnJS: true, minDistance: 2,
    onBegin: () => { ini.current = { g: giro, i: incl }; setGirando(false); },
    onUpdate: (e) => {
      setGiro(ini.current.g + e.translationX / 90);
      setIncl(Math.max(-0.6, Math.min(0.6, ini.current.i + e.translationY / 250)));
    },
  });

  const escala = (altura * 0.9) / corpo.alturaCm;
  const { pontos, cores } = useMemo(
    () => projetar(malha, giro, incl, escala, largura / 2, altura * 0.95),
    [malha, giro, incl, escala, largura, altura],
  );

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <GestureDetector gesture={pan}>
        <View testID="corpo3d" style={{ width: largura, height: altura, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: cor.linha, overflow: 'hidden' }}>
          <Canvas style={{ width: largura, height: altura }}>
            {pontos.length > 0 && <Vertices vertices={pontos} colors={cores} mode="triangles" />}
          </Canvas>
        </View>
      </GestureDetector>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Text style={{ color: cor.suave, fontSize: 12 }}>Arraste para girar</Text>
        <Chip titulo={girando ? '⏸ Parar' : '↻ Girar sozinho'} ativo={girando} onPress={() => setGirando((g) => !g)} />
        <Chip titulo="Frente" ativo={false} onPress={() => { setGirando(false); setGiro(0); setIncl(0.08); }} />
        <Chip titulo="Lado" ativo={false} onPress={() => { setGirando(false); setGiro(Math.PI / 2); setIncl(0.08); }} />
      </View>
    </View>
  );
}
