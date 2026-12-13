import { useEffect, useRef, useState } from 'react';
import {
  ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, HemisphereLight, LinearSRGBColorSpace, Mesh, MeshStandardMaterial,
  PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ganhoDePele, influencias, type Calibracao, type MedidasAvatar } from '../lib/avatarRealista';
import type { PropsCenaGLB } from './CenaGLB';

const BASE = process.env.EXPO_BASE_URL ?? '';

/** Web: avatar realista (GLB do MPFB2) com os morphs de busto, cintura e quadril e o tom de pele. */
export function CenaGLB({ largura, altura, giro, incl, alturaCm, medidas, peleRgb, tomIndice, aoFalhar }: PropsCenaGLB) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const est = useRef<{ desenhar(): void; fim(): void; aplicar(m: MedidasAvatar, alturaCm: number, rgb: number[] | undefined, tom: number | undefined): void; tamanho(w: number, h: number): void; pose(g: number, i: number): void } | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let vivo = true;
    try {
      const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2));
      r.outputColorSpace = SRGBColorSpace;
      r.toneMapping = ACESFilmicToneMapping;
      r.toneMappingExposure = 0.95;
      r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); aoFalhar?.(); });
      const cena = new Scene();
      const pm = new PMREMGenerator(r);
      cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      cena.environmentIntensity = 0.55;
      cena.add(new HemisphereLight(0xffffff, 0xd9cfc6, 0.35));
      const sol = new DirectionalLight(0xfff1e6, 2.1); sol.position.set(-1.6, 2.4, 2.6); cena.add(sol);
      const fria = new DirectionalLight(0xcfe0ff, 0.5); fria.position.set(2, 1, 1.5); cena.add(fria);
      const contra = new DirectionalLight(0xffe8e0, 0.9); contra.position.set(1, 1.5, -2.5); cena.add(contra);
      const cam = new PerspectiveCamera(22, largura / altura, 0.1, 50);
      const grupo = new Group(); cena.add(grupo);
      r.setSize(largura, altura, false);
      let modelo: Object3D | null = null;
      let g = 0, i = 0, w = largura, h = altura, cal: Calibracao | null = null;
      let pendente: { m: MedidasAvatar; a: number; rgb?: number[]; tom?: number } | null = null;
      const meshes: Mesh[] = [];
      const enquadrar = (escalaY: number) => {
        const d = (1.7 * escalaY) / (2 * Math.tan((cam.fov * Math.PI) / 360)) / 0.88;
        cam.position.set(0, 0.85 * escalaY, d); cam.lookAt(0, 0.85 * escalaY, 0);
      };
      const aplicar = () => {
        if (!modelo || !cal || !pendente) return;
        const infl = influencias(cal, pendente.m, pendente.a);
        for (const m of meshes) {
          const dic = m.morphTargetDictionary;
          if (!dic || !m.morphTargetInfluences) continue;
          for (const [nome, v] of Object.entries(infl)) { const k = dic[nome]; if (k !== undefined) m.morphTargetInfluences[k] = v; }
          const mat = m.material as MeshStandardMaterial;
          if (mat.name === 'pele' && pendente.rgb && pendente.tom !== undefined) {
            const [a, b, c] = ganhoDePele(pendente.rgb, pendente.tom);
            mat.color.setRGB(a, b, c, LinearSRGBColorSpace);
          }
        }
        // a pessoa é escalada por inteiro pela altura (o modelo tem 165 cm)
        const k = pendente.a / cal.altura_cm;
        modelo.scale.setScalar(k);
        enquadrar(k);
      };
      const desenhar = () => {
        grupo.rotation.set(0, g, 0);
        grupo.rotation.x = i;
        r.render(cena, cam);
      };
      est.current = {
        desenhar,
        fim: () => {
          // libera a GPU: geometrias, texturas e materiais do avatar, o ambiente e o renderer
          cena.traverse((o) => {
            const m = o as Mesh;
            if (!m.isMesh) return;
            m.geometry.dispose();
            for (const mat of ([] as MeshStandardMaterial[]).concat(m.material as MeshStandardMaterial | MeshStandardMaterial[])) {
              for (const v of Object.values(mat)) if (v && (v as { isTexture?: boolean }).isTexture) (v as { dispose(): void }).dispose();
              mat.dispose();
            }
          });
          cena.environment?.dispose(); pm.dispose(); r.dispose();
        },
        aplicar: (m, a, rgb, tom) => { pendente = { m, a, rgb, tom }; aplicar(); desenhar(); },
        tamanho: (a, b) => { w = a; h = b; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); desenhar(); },
        pose: (gg, ii) => { g = gg; i = ii; desenhar(); },
      };
      Promise.all([
        fetch(`${BASE}/avatar/calibracao.json`).then((x) => x.json() as Promise<Calibracao>),
        new GLTFLoader().loadAsync(`${BASE}/avatar/avatar.glb`),
      ]).then(([c, gltf]) => {
        if (!vivo) return;
        cal = c; modelo = gltf.scene;
        modelo.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) {
            meshes.push(m);
            const mat = m.material as MeshStandardMaterial;
            mat.envMapIntensity = 0.8; mat.metalness = 0;
            if (mat.name === 'pele') { mat.roughness = 0.62; }
          }
        });
        const caixa = new Box3().setFromObject(modelo); const centro = caixa.getCenter(new Vector3());
        modelo.position.set(-centro.x, -caixa.min.y, -centro.z); // pés no chão, no eixo
        const pivo = new Group(); pivo.add(modelo); grupo.add(pivo);
        aplicar(); desenhar(); setPronto(true);
      }).catch((e) => { console.warn('avatar realista falhou', e); aoFalhar?.(); });
    } catch (e) { console.warn('WebGL indisponível', e); aoFalhar?.(); }
    return () => { vivo = false; est.current?.fim(); est.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chaveMed = `${medidas.busto}|${medidas.cintura}|${medidas.quadril}|${medidas.pescoco}|${medidas.ombros}|${alturaCm}|${peleRgb?.join(',')}|${tomIndice}|${pronto}`;
  useEffect(() => { est.current?.aplicar(medidas, alturaCm, peleRgb, tomIndice); }, [chaveMed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { est.current?.tamanho(largura, altura); }, [largura, altura]);
  useEffect(() => { est.current?.pose(giro, incl); }, [giro, incl, pronto]);
  return <canvas ref={ref} style={{ width: largura, height: altura, display: 'block' }} aria-label="Avatar 3D realista" />;
}

export const AVATAR_REALISTA_DISPONIVEL = true;
