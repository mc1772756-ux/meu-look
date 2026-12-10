// Copia os arquivos wasm usados na web para public/ (rodado no postinstall).
const fs = require('fs');
const path = require('path');

fs.mkdirSync('public/ort', { recursive: true });
fs.copyFileSync(require.resolve('canvaskit-wasm/bin/full/canvaskit.wasm'), 'public/canvaskit.wasm');
// ONNX Runtime Web: motor do reconhecimento de peças (só é baixado quando a pessoa liga o recurso)
const ort = path.join(path.dirname(require.resolve('onnxruntime-web')), '..'); // resolve aponta para dist/
for (const f of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  fs.copyFileSync(path.join(ort, 'dist', f), path.join('public/ort', f));
}
