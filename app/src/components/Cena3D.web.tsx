import { createElement, useEffect, useRef, useState } from 'react';
import { criarCena, type Cena } from '../lib/cena3d';
import { CenaSkia, type PropsCena } from './CenaSkia';

/** Web: cena WebGL (three.js). Sem WebGL, cai no desenho Skia. */
export function Cena3D(p: PropsCena) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const cena = useRef<Cena | null>(null);
  const [falhou, setFalhou] = useState(false);
  const { malha, giro, incl, escala, largura, altura } = p;

  useEffect(() => {
    if (!ref.current) return;
    try { cena.current = criarCena(ref.current, largura, altura, () => setFalhou(true)); } catch (e) { console.warn('WebGL indisponível, usando Skia', e); setFalhou(true); return; }
    return () => { cena.current?.fim(); cena.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // contexto perdido: o canvas sai da tela, então libera a cena aqui
  useEffect(() => { if (falhou) { cena.current?.fim(); cena.current = null; } }, [falhou]);

  useEffect(() => { cena.current?.tamanho(largura, altura); }, [largura, altura]);
  useEffect(() => { cena.current?.malha(malha); }, [malha]);
  useEffect(() => {
    cena.current?.desenhar(giro, incl, escala, largura / 2, altura * 0.95);
  }, [malha, giro, incl, escala, largura, altura]);

  if (falhou) return <CenaSkia {...p} />;
  return createElement('canvas', { ref, style: { width: largura, height: altura, display: 'block' }, 'aria-label': 'Avatar 3D' });
}
