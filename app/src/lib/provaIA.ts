/**
 * Prova híbrida: posição inicial da peça sobre a foto (grátis, no aparelho) + refinamento por IA
 * (IDM-VTON num Space do Hugging Face) só para as peças escolhidas.
 */
import { posicaoNoProvador, type Grupo } from './guardaRoupa';
import { limitarEscala } from './camadas';

export type Ret = { x: number; y: number; w: number; h: number };

/**
 * Retângulo inicial da peça (em px da foto exibida), conforme o tipo; mantém a proporção da peça.
 * Parte de cima e casacos seguem a largura da foto (ombros ≈ 60% dela); o centro sobe em foto de corpo inteiro.
 */
export function posicaoInicial(
  foto: { w: number; h: number }, peca: { w: number; h: number; categoria: Grupo; tipo?: string },
): Ret {
  const prop = peca.w / Math.max(1, peca.h);
  let [fracH, cy] = posicaoNoProvador(peca.categoria, peca.tipo);
  let h = foto.h * fracH, w = h * prop, topoMin = 0;
  if ((peca.categoria === 'Parte de cima' || peca.categoria === 'Casacos') && peca.tipo !== 'Cropped') {
    w = foto.w * (peca.categoria === 'Casacos' ? 0.72 : 0.62);
    h = w / prop;
    if (h > foto.h * 0.6) { h = foto.h * 0.6; w = h * prop; }
    cy = foto.h / foto.w > 1.6 ? 0.33 : 0.42;
    topoMin = foto.h * 0.2; // abaixo do queixo: a peça não cobre o rosto
  }
  const x = Math.min(foto.w - w, Math.max(0, foto.w / 2 - w / 2));
  const y = Math.min(foto.h - h, Math.max(topoMin, foto.h * cy - h / 2));
  return { x, y, w, h };
}

export function escalar(r: Ret, k: number): Ret {
  const f = limitarEscala(k);
  const w = r.w * f, h = r.h * f;
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
}

export function mover(r: Ret, dx: number, dy: number, foto: { w: number; h: number }): Ret {
  return { ...r, x: Math.min(foto.w - r.w, Math.max(0, r.x + dx)), y: Math.min(foto.h - r.h, Math.max(0, r.y + dy)) };
}

/** A IA do Space só veste parte de cima; calça, vestido etc. ficam só na prova simples. */
export function iaVesteEssaPeca(grupo: Grupo): boolean {
  return grupo === 'Parte de cima' || grupo === 'Casacos';
}

export const SPACE = 'https://yisol-idm-vton.hf.space';

type Fetch = typeof fetch;
const arquivo = (path: string) => ({ path, meta: { _type: 'gradio.FileData' } });

/** Corpo do pedido ao IDM-VTON (api /tryon). `foto` e `roupa` são caminhos já enviados ao Space. */
export function corpoDoPedido(foto: string, roupa: string, descricao: string, passos = 30, semente = 42) {
  return { data: [{ background: arquivo(foto), layers: [], composite: null }, arquivo(roupa), descricao, true, false, passos, semente] };
}

/** Lê o fluxo SSE do Gradio e devolve o `data` do evento `complete`. */
export function lerEventos(texto: string): unknown[] {
  let evento = '';
  for (const linha of texto.split('\n')) {
    if (linha.startsWith('event:')) evento = linha.slice(6).trim();
    else if (linha.startsWith('data:')) {
      const d = linha.slice(5).trim();
      if (evento === 'error') throw new Error(d && d !== 'null' ? d : 'A IA recusou o pedido (cota do Hugging Face?).');
      if (evento === 'complete') return JSON.parse(d);
    }
  }
  throw new Error('A IA não devolveu imagem.');
}

async function enviar(f: Fetch, token: string, blob: Blob, nome: string): Promise<string> {
  const form = new FormData();
  form.append('files', blob, nome);
  const r = await f(`${SPACE}/gradio_api/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  if (!r.ok) throw new Error(`Falha ao enviar a imagem (${r.status}).`);
  const [path] = await r.json();
  return path as string;
}

/** Veste `roupa` em `foto` com a IA. Devolve a URL da imagem gerada. Precisa do token (gratuito) do Hugging Face. */
export async function provarComIA(
  token: string, foto: Blob, roupa: Blob, descricao: string, f: Fetch = fetch,
): Promise<string> {
  if (!token.trim()) throw new Error('Falta o token do Hugging Face (Perfil).');
  const [pf, pr] = await Promise.all([enviar(f, token, foto, 'foto.jpg'), enviar(f, token, roupa, 'roupa.jpg')]);
  const ini = await f(`${SPACE}/gradio_api/call/tryon`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpoDoPedido(pf, pr, descricao)),
  });
  if (!ini.ok) throw new Error(`A IA recusou o pedido (${ini.status}).`);
  const { event_id } = await ini.json();
  const fim = await f(`${SPACE}/gradio_api/call/tryon/${event_id}`, { headers: { Authorization: `Bearer ${token}` } });
  const saida = lerEventos(await fim.text()) as { url?: string }[];
  const url = saida[0]?.url;
  if (!url) throw new Error('A IA não devolveu imagem.');
  return url;
}
