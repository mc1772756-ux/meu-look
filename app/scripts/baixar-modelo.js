// Baixa os modelos de IA para public/modelos/, em revisões fixas, e confere o sha256.
// Não ficam no git (grandes): o CI baixa antes de gerar o site; localmente: npm run modelo.
//  - Marqo-FashionSigLIP (Apache 2.0): reconhece o tipo da peça.
//  - MoveNet Thunder (Google, Apache 2.0; conversão ONNX Xenova): pose da pessoa para o encaixe da roupa.
//    Só a versão float32 funciona no ONNX Runtime Web (as quantizadas/fp16 dão pontos errados).
const crypto = require('crypto');
const fs = require('fs');

const MODELOS = [
  {
    url: 'https://huggingface.co/Marqo/marqo-fashionSigLIP/resolve/c56244cc94f92419e8369fa71efdaf403b124ce8/onnx/vision_model_q4.onnx',
    sha256: 'a864016eff2d8829ec6088b1593c3c9e75a70e0413e0f02d4a4bbfddc3ef89d3',
    destino: 'public/modelos/fashion-siglip-q4.onnx',
  },
  {
    url: 'https://huggingface.co/Xenova/movenet-singlepose-thunder/resolve/38296077a99667cdad67af5096ce7eeb9b327453/onnx/model.onnx',
    sha256: '3dca9f6e5f8a64dc9935a5be06fd8bf81bf01e696c9c05c6f2a650e0a401b763',
    destino: 'public/modelos/movenet-thunder.onnx',
  },
];

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function baixar({ url, sha256, destino }) {
  if (fs.existsSync(destino) && sha(fs.readFileSync(destino)) === sha256) {
    console.log('Modelo já está em', destino);
    return;
  }
  let b;
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(300000) });
      if (!r.ok) throw new Error(`Download falhou: ${r.status}`);
      b = Buffer.from(await r.arrayBuffer());
      if (sha(b) !== sha256) throw new Error(`sha256 não confere (${destino})`);
      break;
    } catch (e) {
      if (t >= 3) throw e;
      console.log(`Tentativa ${t} falhou (${e.message}), tentando de novo…`);
      await new Promise((ok) => setTimeout(ok, 5000 * t));
    }
  }
  fs.mkdirSync('public/modelos', { recursive: true });
  fs.writeFileSync(destino, b);
  console.log(`Modelo salvo em ${destino} (${(b.length / 1e6).toFixed(1)} MB)`);
}

// Modelo treinado para o app (separa a roupa de cima da pele): vem no próprio repositório, sem download.
const PROPRIO = { origem: require('path').join(__dirname, '..', 'modelos-treinados', 'roupa.onnx'), destino: 'public/modelos/roupa.onnx' };
fs.mkdirSync('public/modelos', { recursive: true });
for (const nome of ['roupa.onnx', 'preencher.onnx']) {
  const origem = require('path').join(__dirname, '..', 'modelos-treinados', nome);
  if (fs.existsSync(origem)) fs.copyFileSync(origem, `public/modelos/${nome}`);
  else console.log('Modelo não encontrado em', origem);
}

(async () => { for (const m of MODELOS) await baixar(m); })().catch((e) => { console.error(e.message); process.exit(1); });
