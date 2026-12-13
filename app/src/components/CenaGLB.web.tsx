import { useEffect, useRef, useState } from 'react';
import {
  ACESFilmicToneMapping, Box3, CanvasTexture, MeshPhysicalMaterial, RepeatWrapping, BoxGeometry, BufferAttribute, InterleavedBufferAttribute, Color, DirectionalLight, Group, HemisphereLight, LinearSRGBColorSpace, Mesh, MeshStandardMaterial,
  PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FORMA_CINTURA, ganhoDePele, influencias, medirTronco, perimetroNaAltura, type Calibracao, type MedidasAvatar } from '../lib/avatarRealista';
import { ART, angulosDaPose, alturaDoChao, calcularPesos, deformar, fatorMembros, type Pesos } from '../lib/poseAvatar';
import type { PropsCenaGLB } from './CenaGLB';

const BASE = process.env.EXPO_BASE_URL ?? '';

type Attr = BufferAttribute | InterleavedBufferAttribute;
/** Copia o atributo (que pode estar intercalado no GLB) para um Float32Array xyz compacto. */
function ler(a: Attr): Float32Array {
  const r = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) { r[i * 3] = a.getX(i); r[i * 3 + 1] = a.getY(i); r[i * 3 + 2] = a.getZ(i); }
  return r;
}
function gravar(a: Attr, v: Float32Array): void {
  for (let i = 0; i < a.count; i++) a.setXYZ(i, v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
  (a as BufferAttribute).needsUpdate = true;
  if ((a as InterleavedBufferAttribute).isInterleavedBufferAttribute) (a as InterleavedBufferAttribute).data.needsUpdate = true;
}

/** Textura de relevo fino (poros) gerada por código: ruído de valor em 512×512 repetido sobre o UV. */
function texturaPoros(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, im = g.createImageData(512, 512);
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (rnd() - 0.5) * 70; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(10, 10);
  return t;
}

/** Web: avatar realista (GLB do MPFB2) com os morphs de busto, cintura e quadril e o tom de pele. */
export function CenaGLB({ largura, altura, giro, incl, alturaCm, medidas, peleRgb, tomIndice, cabeloRgb, peso, pose = 'fotos', doCorpo, aoFalhar }: PropsCenaGLB) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const est = useRef<{ desenhar(): void; fim(): void; aplicar(m: MedidasAvatar, alturaCm: number, rgb: number[] | undefined, tom: number | undefined): void; tamanho(w: number, h: number): void; pose(g: number, i: number): void; posar(p: PropsCenaGLB['pose'], f: PropsCenaGLB['doCorpo'], peso: number | undefined, alturaCm: number, cabelo: number[] | undefined): void } | null>(null);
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
      cena.environmentIntensity = 0.4;
      cena.add(new HemisphereLight(0xffffff, 0xd9cfc6, 0.25));
      const sol = new DirectionalLight(0xfff1e6, 2.6); sol.position.set(-2.2, 2.2, 2.4); cena.add(sol);
      const fria = new DirectionalLight(0xcfe0ff, 0.5); fria.position.set(2, 1, 1.5); cena.add(fria);
      const contra = new DirectionalLight(0xffe8e0, 1.3); contra.position.set(1.5, 1.5, -2.2); cena.add(contra);
      const cam = new PerspectiveCamera(22, largura / altura, 0.1, 50);
      const grupo = new Group(); cena.add(grupo);
      r.setSize(largura, altura, false);
      let modelo: Object3D | null = null;
      let g = 0, i = 0, w = largura, h = altura, cal: Calibracao | null = null;
      let pendente: { m: MedidasAvatar; a: number; rgb?: number[]; tom?: number } | null = null;
      const meshes: Mesh[] = [];
      let poros: CanvasTexture | undefined;
      let cabeloAtual: number[] | undefined;
      type Rep = { pos: Float32Array; nor: Float32Array; morphs: Float32Array[]; pesos: Pesos };
      const reps = new Map<Mesh, Rep>();
      const cadeira = new Group(); grupo.add(cadeira);
      let alturaAtual = 165;
      const posar = (pn: PropsCenaGLB['pose'], f: PropsCenaGLB['doCorpo'], pesoKg: number | undefined, alt: number, cabelo: number[] | undefined) => {
        if (!modelo) return;
        alturaAtual = alt;
        const posic = angulosDaPose(pn ?? 'fotos', f), membros = fatorMembros(pesoKg, alt);
        let minY = Infinity;
        for (const [m, rp] of reps) {
          const geo = m.geometry;
          const pa = geo.getAttribute('position') as Attr, na = geo.getAttribute('normal') as Attr | undefined;
          const novo = deformar(rp.pos, rp.pesos, posic, false, membros);
          gravar(pa, novo);
          if (na) gravar(na, deformar(rp.nor, rp.pesos, posic, true));
          (geo.morphAttributes.position ?? []).forEach((ma, k) => gravar(ma as Attr, deformar(rp.morphs[k], rp.pesos, posic, true)));
          geo.computeBoundingSphere(); geo.computeBoundingBox();
          if (m.material && (m.material as MeshStandardMaterial).name === 'pele') minY = Math.min(minY, alturaDoChao(novo));
        }
        const chao = Number.isFinite(minY) ? minY : 0;
        const k = alt / 165;
        modelo.position.y = -chao * k + (modelo.userData.baseY ?? 0);
        cadeira.children.forEach((c) => { const b = c as Mesh; b.geometry.dispose(); (b.material as MeshStandardMaterial).dispose(); });
        cadeira.clear();
        if (pn === 'sentada') {
          const mat = new MeshStandardMaterial({ color: 0xcdb9a6, roughness: 0.7 });
          const topo = (ART.quadril[1] - 0.075 - chao) * k, e = (x: number, y: number, z: number, w: number, h: number, d: number) => { const b = new Mesh(new BoxGeometry(w * k, h * k, d * k), mat); b.position.set(x * k, y * k, z * k); b.castShadow = true; b.receiveShadow = true; cadeira.add(b); };
          e(0, topo - 0.02 * k, 0.0, 0.46, 0.04, 0.44);
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) e(sx * 0.2, (topo - 0.04 * k) / 2 / k, sz * 0.18, 0.035, (topo - 0.04 * k) / k, 0.035);
        }
        void cabelo;
      };
      const enquadrar = (escalaY: number) => {
        const d = (1.7 * escalaY) / (2 * Math.tan((cam.fov * Math.PI) / 360)) / 0.88;
        cam.position.set(0, 0.85 * escalaY, d); cam.lookAt(0, 0.85 * escalaY, 0);
      };
      const aplicar = () => {
        if (!modelo || !cal || !pendente) return;
        let infl = influencias(cal, pendente.m, pendente.a);
        // fecha o laço: mede a malha com esses pesos e corrige o que sobrou (os morphs se influenciam entre si)
        const corpo = meshes.find((q) => (q.material as MeshStandardMaterial).name === 'pele'), rp = corpo && reps.get(corpo);
        if (corpo && rp && corpo.geometry.index) {
          const f = cal.altura_cm / Math.max(100, pendente.a), corr: Partial<Record<keyof MedidasAvatar, number>> = {};
          const dic = corpo.morphTargetDictionary ?? {}, nomes = Object.keys(dic);
          for (let it = 0; it < 5; it++) {
            const pos = new Float32Array(rp.pos);
            nomes.forEach((nm) => { const w = infl[nm] ?? 0; if (w) { const dl = rp.morphs[dic[nm]]; for (let j = 0; j < pos.length; j++) pos[j] += dl[j] * w; } });
            const med = medirTronco(pos, corpo.geometry.index.array, cal.niveis);
            let ajustou = false; if ((globalThis as { __AVATAR_DEBUG?: boolean }).__AVATAR_DEBUG) console.warn('avatar-loop', it, JSON.stringify(med), JSON.stringify(corr));
            for (const k of ['busto', 'cintura', 'quadril'] as const) {
              const alvo = pendente.m[k];
              if (!alvo || alvo <= 0) continue;
              const erro = alvo * f - med[k];
              if (Math.abs(erro) > 0.4) { corr[k] = Math.max(-10, Math.min(10, (corr[k] ?? 0) + erro)); ajustou = true; }
            }
            if (!ajustou) break;
            infl = influencias(cal, pendente.m, pendente.a, corr);
          }
        }
        for (const m of meshes) {
          const dic = m.morphTargetDictionary;
          if (dic && m.morphTargetInfluences) for (const [nome, v] of Object.entries(infl)) { const k = dic[nome]; if (k !== undefined) m.morphTargetInfluences[k] = v; }
          const mat = m.material as MeshStandardMaterial;
          if (mat.name === 'cabelo' && cabeloAtual) mat.color.setRGB(cabeloAtual[0] / 255, cabeloAtual[1] / 255, cabeloAtual[2] / 255, SRGBColorSpace);
          if (mat.name === 'sobrancelha' && cabeloAtual) mat.color.setRGB((cabeloAtual[0] / 255) * 0.55, (cabeloAtual[1] / 255) * 0.55, (cabeloAtual[2] / 255) * 0.55, SRGBColorSpace);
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
          cadeira.children.forEach((c) => { const b = c as Mesh; b.geometry.dispose(); (b.material as MeshStandardMaterial).dispose(); });
          cena.environment?.dispose(); pm.dispose(); r.dispose();
        },
        aplicar: (m, a, rgb, tom) => { pendente = { m, a, rgb, tom }; aplicar(); desenhar(); },
        tamanho: (a, b) => { w = a; h = b; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); desenhar(); },
        pose: (gg, ii) => { g = gg; i = ii; desenhar(); },
        posar: (pn, f, pk, alt, cab) => { cabeloAtual = cab; posar(pn, f, pk, alt, cab); aplicar(); desenhar(); },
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
            m.morphTargetDictionary && Object.entries(m.morphTargetDictionary).forEach(([nm, k]) => {
              if (!nm.startsWith('measure-waist-circ')) return;
              const ma = m.geometry.morphAttributes.position[k] as Attr;
              for (let v = 0; v < ma.count; v++) ma.setXYZ(v, ma.getX(v) * FORMA_CINTURA.x, ma.getY(v), ma.getZ(v) * FORMA_CINTURA.z);
              (ma as BufferAttribute).needsUpdate = true;
            });
            const pos = ler(m.geometry.getAttribute('position') as Attr), na = m.geometry.getAttribute('normal') as Attr | undefined;
            reps.set(m, { pos, nor: na ? ler(na) : new Float32Array(0), morphs: (m.geometry.morphAttributes.position ?? []).map((a) => ler(a as Attr)), pesos: calcularPesos(pos) });
            m.frustumCulled = false;
            const mat = m.material as MeshStandardMaterial;
            mat.envMapIntensity = 0.8; mat.metalness = 0;
            if (mat.name === 'pele') {
              // pele menos de plástico: reflexo suave nas bordas (sheen quente, no lugar do espalhamento sob a pele) e poros em relevo
              const fis = new MeshPhysicalMaterial({ map: mat.map, color: mat.color, side: mat.side, metalness: 0, envMapIntensity: 0.8 });
              fis.name = 'pele'; fis.roughness = 0.6; fis.sheen = 0.7; fis.sheenRoughness = 0.5; fis.sheenColor = new Color(1, 0.62, 0.52);
              fis.bumpMap = poros ??= texturaPoros(); fis.bumpScale = 0.6;
              m.material = fis; mat.dispose();
            }
            if (mat.name === 'roupa') {
              // tecido: brilho felpudo nas bordas, sem o aspecto de casca dura
              const t = new MeshPhysicalMaterial({ color: mat.color, side: mat.side, roughness: 0.8, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new Color(0.2, 0.2, 0.22) });
              t.name = 'roupa'; m.material = t;
            }
          }
        });
        const caixa = new Box3().setFromObject(modelo); const centro = caixa.getCenter(new Vector3());
        modelo.position.set(-centro.x, -caixa.min.y, -centro.z); // pés no chão, no eixo
        modelo.userData.baseY = -caixa.min.y;
        const pivo = new Group(); pivo.add(modelo); grupo.add(pivo);
        if ((globalThis as { __AVATAR_DEBUG?: boolean }).__AVATAR_DEBUG) {
          // só para a bancada de testes: perímetros (cm, já na altura da pessoa) na pose atual, morphs aplicados
          (globalThis as Record<string, unknown>).__avatar = {
            medir: (pesosMorph?: Record<string, number>) => {
              const corpo = meshes.find((m) => (m.material as MeshStandardMaterial).name === 'pele'); if (!corpo) return {};
              const rp = reps.get(corpo)!, dic = corpo.morphTargetDictionary ?? {}, pos = new Float32Array(rp.pos);
              Object.keys(dic).forEach((nm) => { const w = pesosMorph ? pesosMorph[nm] ?? 0 : corpo.morphTargetInfluences?.[dic[nm]] ?? 0; if (w) { const dl = rp.morphs[dic[nm]]; for (let j = 0; j < pos.length; j++) pos[j] += dl[j] * w; } });
              const m = medirTronco(pos, corpo.geometry.index!.array, cal?.niveis), esc = (pendente?.a ?? 165) / 165;
              return { busto: +(m.busto * esc).toFixed(1), cintura: +(m.cintura * esc).toFixed(1), quadril: +(m.quadril * esc).toFixed(1) };
            },
            fatia: (pesosMorph: Record<string, number>, y: number, xm: number) => {
              const corpo = meshes.find((m) => (m.material as MeshStandardMaterial).name === 'pele'); if (!corpo) return 0;
              const rp = reps.get(corpo)!, dic = corpo.morphTargetDictionary ?? {}, pos = new Float32Array(rp.pos);
              Object.keys(dic).forEach((nm) => { const w = pesosMorph[nm] ?? 0; if (w) { const dl = rp.morphs[dic[nm]]; for (let j = 0; j < pos.length; j++) pos[j] += dl[j] * w; } });
              return perimetroNaAltura(pos, corpo.geometry.index!.array, y, xm) * 100;
            },
          };
        }
        aplicar(); desenhar(); setPronto(true);
      }).catch((e) => { console.warn('avatar realista falhou', e); aoFalhar?.(); });
    } catch (e) { console.warn('WebGL indisponível', e); aoFalhar?.(); }
    return () => { vivo = false; est.current?.fim(); est.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chaveMed = `${medidas.busto}|${medidas.cintura}|${medidas.quadril}|${medidas.pescoco}|${medidas.ombros}|${alturaCm}|${peleRgb?.join(',')}|${tomIndice}|${pronto}`;
  useEffect(() => { est.current?.aplicar(medidas, alturaCm, peleRgb, tomIndice); }, [chaveMed]); // eslint-disable-line react-hooks/exhaustive-deps
  const chaveCab = `${cabeloRgb?.join(',')}|${peso}|${pose}|${JSON.stringify(doCorpo ?? {})}|${alturaCm}|${pronto}`;
  useEffect(() => { est.current?.posar(pose, doCorpo, peso, alturaCm, cabeloRgb); }, [chaveCab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { est.current?.tamanho(largura, altura); }, [largura, altura]);
  useEffect(() => { est.current?.pose(giro, incl); }, [giro, incl, pronto]);
  return <canvas ref={ref} style={{ width: largura, height: altura, display: 'block' }} aria-label="Avatar 3D realista" />;
}

export const AVATAR_REALISTA_DISPONIVEL = true;
