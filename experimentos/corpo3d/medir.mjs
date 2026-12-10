// node medir.mjs <corpo.ts> <nome> <lista de poses>
import fs from 'node:fs';
const [,, lib, nome, lista] = process.argv;
const L = await import(lib);
const W = 900, H = 1000;
const sil = (p) => L.medirSilhueta(L.segmentarPessoa(new Uint8ClampedArray(fs.readFileSync(`/tmp/c3d/sint/${nome}_${p}.rgba`)), W, H));
const s = {}; for (const p of L.POSES) s[p] = sil(p);
const extras = (lista || '').split(',').filter(Boolean).map((p) => ({ pose: p.replace(/#\d+$/, ''), sil: sil(p.replace(/#\d+$/, '')) }));
const c = L.montarCorpo(s, 165, extras);
const real = JSON.parse(fs.readFileSync(`/tmp/c3d/sint/${nome}.json`));
const m = L.medidas(c);
console.log(JSON.stringify({ nome, n: 4 + extras.length, m, erro: Object.fromEntries(Object.keys(m).map((k) => [k, +(m[k] - real[k]).toFixed(1)])) }));
