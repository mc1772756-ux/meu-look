import { useMemo } from 'react';
import { Canvas, Vertices } from '@shopify/react-native-skia';
import { projetar, type Malha } from '../lib/corpo';

export type PropsCena = { malha: Malha; giro: number; incl: number; escala: number; largura: number; altura: number };

/** Desenho por vértices (Skia): funciona em qualquer plataforma, sem GPU 3D. */
export function CenaSkia({ malha, giro, incl, escala, largura, altura }: PropsCena) {
  const { pontos, cores } = useMemo(
    () => projetar(malha, giro, incl, escala, largura / 2, altura * 0.95),
    [malha, giro, incl, escala, largura, altura],
  );
  return (
    <Canvas style={{ width: largura, height: altura }}>
      {pontos.length > 0 && <Vertices vertices={pontos} colors={cores} mode="triangles" />}
    </Canvas>
  );
}
