const fs=require('node:fs'), path=require('node:path');
const root=__dirname, src=path.join(root,'_pdf_tmp','package'), out=path.join(root,'_site');
const v=JSON.parse(fs.readFileSync(path.join(root,'version.json'),'utf8')).version;
if(typeof v!=='string'||!/^\d+$/.test(v)) throw Error('Invalid release version');
const required=['index.html','sw.js','version.json','update.html',`viewer-${v}.js`,`viewer-${v}.css`,`manifest-${v}.webmanifest`,`update-${v}.js`,'icon-192.png','icon-512.png','vendor/rhwp.js','vendor/rhwp_bg.wasm'];
for(const f of required)if(!fs.statSync(path.join(root,f)).isFile())throw Error('Missing: '+f);
const wasm=fs.readFileSync(path.join(root,'vendor/rhwp_bg.wasm'));if(wasm.length<8||wasm.readUInt32BE(0)!==0x0061736d)throw Error('RHWP WASM invalid or Git LFS pointer; keep original vendor files');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(root))if(/^(index\.html|sw\.js|version\.json|update\.html|icon-\d+\.png|viewer-\d+\.(js|css)|update-\d+\.js|manifest-\d+\.webmanifest)$/.test(f))fs.copyFileSync(path.join(root,f),path.join(out,f));
fs.cpSync(path.join(root,'vendor'),path.join(out,'vendor'),{recursive:true});
const pdf=path.join(out,'pdf-engine');fs.mkdirSync(pdf,{recursive:true});
for(const f of ['pdf.mjs','pdf.worker.mjs'])fs.copyFileSync(path.join(src,'legacy','build',f),path.join(pdf,f));
const assets=[];for(const dir of ['cmaps','standard_fonts','wasm']){const from=path.join(src,dir);if(!fs.existsSync(from))continue;const to=path.join(pdf,dir);fs.mkdirSync(to,{recursive:true});for(const f of fs.readdirSync(from).sort()){if(!fs.statSync(path.join(from,f)).isFile())continue;if(!/^[\w.-]+$/.test(f))throw Error('Unexpected asset name '+f);fs.copyFileSync(path.join(from,f),path.join(to,f));assets.push('pdf-engine/'+dir+'/'+f);}}
if(!assets.some(f=>f.startsWith('pdf-engine/cmaps/'))||!assets.some(f=>f.startsWith('pdf-engine/standard_fonts/')))throw Error('PDF font resources missing');
fs.copyFileSync(path.join(src,'LICENSE'),path.join(pdf,'LICENSE'));fs.writeFileSync(path.join(pdf,'assets.json'),JSON.stringify(assets));
for(const f of [...required,...assets,'pdf-engine/pdf.mjs','pdf-engine/pdf.worker.mjs','pdf-engine/assets.json'])if(!fs.statSync(path.join(out,f)).size)throw Error('Empty output: '+f);
console.log('READY: '+v+', PDF assets: '+assets.length);
