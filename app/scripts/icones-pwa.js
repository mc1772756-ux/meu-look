// Gera os ícones do PWA em public/ a partir de assets/pwa/icone.svg (usa Playwright).
// Uso: node scripts/icones-pwa.js assets/pwa/icone.svg public
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const src=fs.readFileSync(process.argv[2],'utf8');const out=process.argv[3];const b=await chromium.launch();
const jobs=[['icon-512.png',512,1,48],['icon-192.png',192,1,48],['apple-touch-icon.png',180,1,0],['icon-maskable-512.png',512,0.78,0]];
for(const [n,s,sc,rx] of jobs){const p=await b.newPage({viewport:{width:s,height:s}});
const svg=src.replace('scale(1)','scale('+sc+')').replace('<rect width="512" height="512"',`<rect width="512" height="512" rx="${rx}"`);
await p.setContent(`<style>html,body{margin:0;background:transparent}</style>${svg.replace('<svg ','<svg width="'+s+'" height="'+s+'" ')}`);
await p.screenshot({path:out+'/'+n,omitBackground:true});await p.close();}
await b.close()})();
