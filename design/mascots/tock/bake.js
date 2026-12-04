const fs=require('fs');const path=require('path');const dir=process.argv[2];
globalThis.window=globalThis;eval(fs.readFileSync(path.join(dir,'courier.js'),'utf8'));
const svg=Courier({pid:'',face:'idle',pose:'hero'}).replace('<svg ','<svg id="courier" role="img" aria-label="The guild courier, Focus Guild mascot" ');
fs.writeFileSync(path.join(dir,'hero.svg'),svg);
fs.writeFileSync(path.join(dir,'hero.html'),`<!doctype html><html><head><meta charset="utf-8"><title>The guild courier</title><style>html,body{margin:0;background:#150F38}body{width:1024px;height:1024px}#courier{width:1024px;height:1024px;display:block}</style></head><body>\n${svg}\n</body></html>\n`);
const js=fs.readFileSync(path.join(dir,'courier.js'),'utf8');
const sh=fs.readFileSync(path.join(dir,'sheet-src.html'),'utf8').replace('<script src="courier.js"></script>','<script>\n'+js+'\n</script>');
fs.writeFileSync(path.join(dir,'sheet.html'),sh);
console.log('hero.svg bytes',Buffer.byteLength(svg),'courier.js bytes',Buffer.byteLength(js));
