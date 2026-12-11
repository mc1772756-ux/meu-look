// Cena 3D (WebGL, three.js) para o avatar: malha com luz suave, reflexo de ambiente e brilho de pele.
// Só web por enquanto; no celular nativo o app usa o desenhador Skia (Corpo3D).
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Color, DirectionalLight, Mesh, MeshPhysicalMaterial,
  OrthographicCamera, PCFSoftShadowMap, PMREMGenerator, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Malha } from './corpo';

export type Cena = {
  /** troca a malha (já na pose e vestida) */
  malha(m: Malha): void;
  /** desenha: giro e inclinação em rad, escala em px por cm, origem na tela (px) */
  desenhar(giro: number, incl: number, escala: number, ox: number, oy: number): void;
  tamanho(w: number, h: number): void;
  fim(): void;
};

const srgbParaLinear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const TAB = Float32Array.from({ length: 256 }, (_, i) => srgbParaLinear(i));

export function criarCena(canvas: HTMLCanvasElement, w: number, h: number, aoPerder?: () => void): Cena {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, 2));
  r.outputColorSpace = SRGBColorSpace;
  r.toneMapping = ACESFilmicToneMapping;
  r.toneMappingExposure = 0.85;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); aoPerder?.(); });
  const cena = new Scene();
  const pm = new PMREMGenerator(r);
  const amb = pm.fromScene(new RoomEnvironment(), 0.04);
  cena.environment = amb.texture;
  cena.environmentIntensity = 0.3;
  const luz = (cor: number, forca: number, x: number, y: number, z: number) => { const l = new DirectionalLight(cor, forca); l.position.set(x, y, z); cena.add(l); return l; };
  const sol = luz(0xfff0e4, 1.7, -0.35, 0.45, 0.82); // principal, quente
  sol.position.multiplyScalar(1500);
  sol.target.position.set(0, 450, 0);
  cena.add(sol.target);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, near: 100, far: 4000 });
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 1.2;
  sol.shadow.radius = 4;
  r.shadowMap.enabled = true;
  r.shadowMap.type = PCFSoftShadowMap;
  luz(0xcfe0ff, 0.3, 0.7, -0.1, 0.5); // preenchimento frio
  luz(0xffe8e0, 0.8, 0.5, 0.5, -0.9); // contraluz: contorno suave
  const mat = new MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.52, metalness: 0, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new Color(1, 0.72, 0.66),
    clearcoat: 0.06, clearcoatRoughness: 0.5,
  });
  // pele: luz "embrulhada" e sombra avermelhada (espalhamento sob a pele, aproximado)
  const ancoras = ['#include <common>', '#include <begin_vertex>', '#include <color_fragment>', '#include <normal_fragment_maps>', '#include <roughnessmap_fragment>', '#include <opaque_fragment>'];
  mat.onBeforeCompile = (sh) => {
    // se o three mudar esses pontos de encaixe, o efeito de pele some em silêncio: avisa
    for (const a of ancoras) if (!sh.fragmentShader.includes(a) && !sh.vertexShader.includes(a)) console.warn('cena3d: âncora de shader ausente', a);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMat;\nvarying float vMat;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vMat;
varying vec3 vObj;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
      // cor: variação suave da pele (rubor, manchas leves) e fios no cabelo
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vMat < 0.5) {
        float lo = vn(vObj * 0.12), fino = vn(vObj * 2.4);
        diffuseColor.rgb *= 0.95 + 0.1 * lo + 0.04 * fino;
        diffuseColor.r *= 1.0 + 0.05 * (vn(vObj * 0.3 + 7.0) - 0.5);
      } else if (vMat < 1.5) {
        float fio = vn(vec3(vObj.x * 9.0, vObj.y * 0.5, vObj.z * 9.0));
        diffuseColor.rgb *= 0.72 + 0.55 * fio;
      }`)
      // pele: poros e relevo mínimo por bump procedural
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vMat < 0.5) {
        float hh = vn(vObj * 5.5) * 0.6 + vn(vObj * 13.0) * 0.4;
        vec2 dH = vec2(dFdx(hh), dFdy(hh)) * 0.018;
        vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
        vec3 R1 = cross(sY, normal), R2 = cross(normal, sX);
        float det = dot(sX, R1);
        vec3 gr = sign(det) * (dH.x * R1 + dH.y * R2);
        vec3 nn = abs(det) * normal - gr;
        if (dot(nn, nn) > 1e-12) normal = normalize(nn);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vMat > 2.5 ? 0.08 : (vMat > 1.5 ? 0.88 : (vMat > 0.5 ? 0.42 : roughnessFactor));')
      .replace(
        '#include <opaque_fragment>',
        `float sss = clamp(1.0 - dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
         outgoingLight += (vMat < 0.5 ? 1.0 : 0.0) * diffuseColor.rgb * vec3(0.16, 0.035, 0.02) * pow(sss, 2.2);
         #include <opaque_fragment>`,
      );
  };
  const mesh = new Mesh(new BufferGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  cena.add(mesh);
  const cam = new OrthographicCamera(-w / 2, w / 2, 0, -h, -5000, 5000);
  cam.position.set(0, 0, 1000);
  let W = w, H = h;
  r.setSize(w, h, false);

  return {
    malha(m) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(m.pos, 3));
      const nv = m.pos.length / 3, cor = new Float32Array(nv * 3);
      for (let i = 0; i < nv * 3; i++) cor[i] = TAB[m.cor ? m.cor[i] : 230];
      g.setAttribute('color', new BufferAttribute(cor, 3));
      const mt = new Float32Array(nv);
      if (m.mat) for (let i = 0; i < nv; i++) mt[i] = m.mat[i];
      g.setAttribute('aMat', new BufferAttribute(mt, 1));
      g.setIndex(new BufferAttribute(m.tris, 1));
      g.computeVertexNormals();
      mesh.geometry.dispose();
      mesh.geometry = g;
    },
    desenhar(giro, incl, escala, ox, oy) {
      mesh.rotation.set(incl, giro, 0, 'XYZ');
      mesh.scale.setScalar(escala);
      cam.left = -ox; cam.right = W - ox; cam.top = oy; cam.bottom = oy - H;
      cam.updateProjectionMatrix();
      r.render(cena, cam);
    },
    tamanho(nw, nh) { W = nw; H = nh; r.setSize(nw, nh, false); },
    fim() { mesh.geometry.dispose(); mat.dispose(); amb.dispose(); pm.dispose(); r.dispose(); },
  };
}
