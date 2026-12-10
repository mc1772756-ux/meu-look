// Baixa o modelo de visão (Marqo-FashionSigLIP, Apache 2.0) para public/modelos/, numa revisão fixa,
// e confere o sha256. Não fica no git (61 MB): o CI baixa antes de gerar o site; localmente: npm run modelo.
const crypto = require('crypto');
const fs = require('fs');

const REVISAO = 'c56244cc94f92419e8369fa71efdaf403b124ce8';
const URL_MODELO = `https://huggingface.co/Marqo/marqo-fashionSigLIP/resolve/${REVISAO}/onnx/vision_model_q4.onnx`;
const SHA256 = 'a864016eff2d8829ec6088b1593c3c9e75a70e0413e0f02d4a4bbfddc3ef89d3';
const DESTINO = 'public/modelos/fashion-siglip-q4.onnx';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  if (fs.existsSync(DESTINO) && sha(fs.readFileSync(DESTINO)) === SHA256) {
    console.log('Modelo já está em', DESTINO);
    return;
  }
  let b;
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(URL_MODELO, { signal: AbortSignal.timeout(300000) });
      if (!r.ok) throw new Error(`Download falhou: ${r.status}`);
      b = Buffer.from(await r.arrayBuffer());
      if (sha(b) !== SHA256) throw new Error('sha256 do modelo não confere');
      break;
    } catch (e) {
      if (t >= 3) throw e;
      console.log(`Tentativa ${t} falhou (${e.message}), tentando de novo…`);
      await new Promise((ok) => setTimeout(ok, 5000 * t));
    }
  }
  fs.mkdirSync('public/modelos', { recursive: true });
  fs.writeFileSync(DESTINO, b);
  console.log(`Modelo salvo em ${DESTINO} (${(b.length / 1e6).toFixed(1)} MB)`);
})().catch((e) => { console.error(e.message); process.exit(1); });
