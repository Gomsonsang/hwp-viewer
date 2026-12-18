const $=id=>document.getElementById(id);const logs=[];let doc=null,Doc=null,p=0,n=0,zoom=1,busy=false;const log=(s)=>{logs.push(new Date().toISOString()+' '+String(s));if(logs.length>50)logs.shift()};const status=s=>{$('status').textContent=s;log(s)};window.addEventListener('error',e=>log('JS: '+(e.message||'resource error')+' '+(e.filename||e.target?.src||'unknown')+':'+(e.lineno||0)));window.addEventListener('unhandledrejection',e=>log('Promise: '+String(e.reason)));let ctx=document.createElement('canvas').getContext('2d');globalThis.measureTextWidth=(font,text)=>{ctx.font=mapFont(font);return ctx.measureText(text).width};
let checking=false, engineReady=false;
const offlineLabel=s=>{$('offline').textContent=s;log(s)};
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
async function probe(){const w=navigator.serviceWorker.controller;if(!w)return null;return new Promise(resolve=>{const ch=new MessageChannel();const timer=setTimeout(()=>{ch.port1.close();resolve(null)},2000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};w.postMessage({type:'CHECK1204'},[ch.port2])})}
async function offline(){if(checking)return;checking=true;try{if(!navigator.serviceWorker)throw Error('Service Worker 미지원');offlineLabel('오프라인 검사 중');let reg; if(navigator.onLine){reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});reg.update().catch(e=>log('update: '+e));}else reg=await navigator.serviceWorker.getRegistration();if(!reg)throw Error('오프라인 설치 기록 없음');const end=Date.now()+600000;while(Date.now()<end){const d=await probe();if(d&&d.version==='1204'&&d.ok){if(engineReady){offlineLabel('오프라인 준비 완료 ('+d.count+'/'+d.count+')');navigator.serviceWorker.controller?.postMessage({type:'HWP_PRUNE',version:'1204'});return}offlineLabel('캐시 완료 · 엔진 초기화 확인 중');}else if(!navigator.onLine){throw Error('오프라인 캐시 또는 제어 미완료');}else{const installing=reg.installing;if(installing&&installing.state==='redundant')throw Error('오프라인 설치 실패 · 인터넷 연결 후 다시 실행하세요');}await wait(1200)}throw Error('10분 내 설치 완료되지 않음');}catch(e){offlineLabel('오프라인 미완료: '+e.message);log('SW: '+e)}finally{checking=false}}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.version!=='1204')return;const s=e.data.error?'저장 실패: '+e.data.error:'오프라인 저장 '+e.data.done+'/'+e.data.total+' '+e.data.file;offlineLabel(s);});
function safeSvg(raw){const xml=new DOMParser().parseFromString(raw,'image/svg+xml');if(xml.documentElement.localName!=='svg'||xml.querySelector('parsererror'))throw Error('SVG 형식 오류');for(const el of [...xml.querySelectorAll('*')]){if(['script','foreignObject','iframe','object','embed','a','animate','set','animateTransform','animateMotion'].includes(el.localName)){el.remove();continue}for(const a of [...el.attributes]){const k=a.localName.toLowerCase(),v=a.value.trim();if(k.startsWith('on')||((k==='href'||k==='src')&&!/^#|^data:image\/(png|jpeg|gif|webp);base64,/i.test(v))||/url\(\s*['"]?(?!#|data:image\/)/i.test(v)&&v.includes('url('))el.removeAttributeNode(a)}}return document.importNode(xml.documentElement,true)}
const vp=$('viewport'), paper=$('paper');let observer=null,slots=[],scrollFrame=0,printing=false;
function sync(){ $('page').value=p+1;$('total').textContent='/ '+n;for(const b of $('pages').children)b.classList.toggle('active',Number(b.dataset.p)===p); }
let columns=1, generation=0, pdfModule=null;
async function renderNode(d,i,scale=1){
 if(d.kind!=='pdf'){const svg=safeSvg(d.renderPageSvg(i));applyFonts(svg);const v=svg.viewBox.baseVal;return {node:svg,ratio:v.width&&v.height?v.width/v.height:.707};}
 const page=await d.pdf.getPage(i+1), base=page.getViewport({scale:1});
 const target=Math.min(2.5,Math.max(1,scale),Math.sqrt(6500000/(base.width*base.height)));
 const view=page.getViewport({scale:target}), canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
 await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
 return {node:canvas,ratio:base.width/base.height,pdfPage:page,pdfBase:base};
}
async function paint(i){const slot=slots[i], d=doc, g=generation;if(!slot||slot.dataset.loaded||slot.dataset.pending)return;slot.dataset.pending='1';try{const result=await renderNode(d,i,slot.clientWidth/600*(devicePixelRatio||1));if(g!==generation||d!==doc||!slot.isConnected)return;slot.replaceChildren(result.node);slot.dataset.loaded='1';slot.style.aspectRatio=String(result.ratio);const layer=attachInk(slot,i,result.ratio);if(result.pdfPage)loadPdfTextRects(layer,result.pdfPage,result.pdfBase);}catch(e){if(g===generation){slot.textContent='페이지 렌더링 실패: '+e;log(e);}}finally{delete slot.dataset.pending;}}
function layout(){paper.classList.toggle('two-page',columns===2);const w=Math.max(100,vp.clientWidth-(focusMode?0:28));paper.style.width=Math.round(w*zoom)+'px';paper.style.gridTemplateColumns=`repeat(${columns},minmax(0,1fr))`;}
function build(ratio=.707){generation++;observer?.disconnect();slots=[];paper.replaceChildren();const frag=document.createDocumentFragment();for(let i=0;i<n;i++){const slot=document.createElement('div');slot.className='page-slot';slot.style.aspectRatio=String(ratio);slot.textContent=(i+1)+'쪽';slots.push(slot);frag.append(slot);}paper.append(frag);layout();observer=new IntersectionObserver(entries=>{if(printing)return;for(const e of entries){const i=Number(e.target.dataset.index);if(e.isIntersecting)paint(i);else if(Math.abs(i-p)>6&&e.target.dataset.loaded&&activeInk?.page!==i){e.target.replaceChildren(document.createTextNode((i+1)+'쪽'));delete e.target.dataset.loaded;}}},{root:vp,rootMargin:'500px 0px'});slots.forEach((slot,i)=>{slot.dataset.index=i;observer.observe(slot)});paint(0);if(columns===2&&n>1)paint(1);sync();}
function go(i){if(!doc||busy)return;p=Math.max(0,Math.min(n-1,i||0));paint(p);slots[p]?.scrollIntoView({block:'start',inline:'nearest'});sync();}
$('viewmode').onchange=()=>{const old=p;columns=Number($('viewmode').value);layout();if(doc)go(old);};
// In-app distraction-free mode, including iPad standalone web apps.
const pageList=$('pages'), togglePages=$('togglepages'), exitFocus=$('exitfocus');
let focusMode=false;
function setFocusMode(enabled){
 if(!!enabled===focusMode||printing||busy)return;
 closeInkPopup();
 const old=vp.getBoundingClientRect();
 const anchor=doc?zoomAnchor(old.left+vp.clientWidth/2,old.top+vp.clientHeight/2):null;
 focusMode=!!enabled;
 document.body.classList.toggle('focus-mode',focusMode);
 pageList.hidden=focusMode;
 exitFocus.hidden=!focusMode;thisFocusInk();
 togglePages.setAttribute('aria-pressed',String(focusMode));
 layout();
 if(anchor){const r=vp.getBoundingClientRect();applyZoom(zoom,anchor,r.left+vp.clientWidth/2,r.top+vp.clientHeight/2);}
 if(focusMode)exitFocus.focus({preventScroll:true});else togglePages.focus({preventScroll:true});
}
togglePages.onclick=()=>setFocusMode(true);
exitFocus.onclick=()=>setFocusMode(false);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusMode){e.preventDefault();setFocusMode(false)}});

vp.addEventListener('scroll',()=>{if(printing||scrollFrame||!slots.length)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;const y=vp.getBoundingClientRect().top+vp.clientHeight*.35;let lo=0,hi=Math.ceil(slots.length/columns)-1;while(lo<hi){const mid=(lo+hi)>>1;const row=slots.slice(mid*columns,Math.min(n,(mid+1)*columns));if(Math.max(...row.map(x=>x.getBoundingClientRect().bottom))<y)lo=mid+1;else hi=mid;}const idx=lo*columns;if(Math.floor(p/columns)!==lo){p=idx;sync();}})});
$('prev').onclick=()=>go(p-columns);$('next').onclick=()=>go(p+columns);$('page').onchange=()=>go(Number($('page').value)-1);function changeZoom(z){if(!doc||busy||printing)return;const r=vp.getBoundingClientRect();const x=r.left+vp.clientWidth/2,y=r.top+vp.clientHeight/2;const a=zoomAnchor(x,y);applyZoom(z,a,x,y)}$('minus').onclick=()=>changeZoom(Math.max(.4,zoom-.2));$('plus').onclick=()=>changeZoom(Math.min(3,zoom+.2));$('fit').onclick=()=>changeZoom(1);window.addEventListener('resize',layout);navigator.serviceWorker?.addEventListener('controllerchange',offline);
// Pinch zoom is confined to the document viewport, preserving normal one-finger scrolling.
function zoomAnchor(x,y){
  const pr=paper.getBoundingClientRect();
  let lo=0,hi=slots.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(slots[mid].getBoundingClientRect().bottom<y)lo=mid+1;else hi=mid;}
  const slot=slots[lo], r=slot?.getBoundingClientRect()||pr;
  return {slot, fx:(x-pr.left)/Math.max(1,pr.width), fy:(y-r.top)/Math.max(1,r.height)};
}
function applyZoom(z,a,x,y){
  zoom=Math.max(.4,Math.min(3,z));layout();
  const pr=paper.getBoundingClientRect(),r=a.slot?.getBoundingClientRect()||pr;
  vp.scrollLeft+=pr.left+a.fx*pr.width-x;
  vp.scrollTop+=r.top+a.fy*r.height-y;
}
function touchPair(t){const a=t[0],b=t[1];return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)};}
let pinch=null;
vp.addEventListener('touchstart',e=>{
  if(e.touches.length!==2||!doc||busy||printing)return;
  cancelInk();fingerPan=null;
  if(e.cancelable)e.preventDefault();
  const q=touchPair(e.touches);pinch={distance:Math.max(1,q.d),zoom,anchor:zoomAnchor(q.x,q.y)};
},{passive:false});
vp.addEventListener('touchmove',e=>{
  if(e.touches.length!==2||!pinch)return;
  if(e.cancelable)e.preventDefault();
  const q=touchPair(e.touches);applyZoom(pinch.zoom*q.d/pinch.distance,pinch.anchor,q.x,q.y);
},{passive:false});
function endPinch(e){if(e.touches.length<2)pinch=null;}
vp.addEventListener('touchend',endPinch);vp.addEventListener('touchcancel',()=>{pinch=null});
for(const type of ['gesturestart','gesturechange','gestureend'])vp.addEventListener(type,e=>{if(doc&&e.cancelable)e.preventDefault()},{passive:false});

async function openPdf(bytes){if(!pdfModule){pdfModule=await import('./pdf-engine/pdf.mjs');pdfModule.GlobalWorkerOptions.workerSrc=new URL('./pdf-engine/pdf.worker.mjs',import.meta.url).href;}const task=pdfModule.getDocument({data:bytes,cMapUrl:new URL('./pdf-engine/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./pdf-engine/standard_fonts/',import.meta.url).href,isEvalSupported:false,disableFontFace:false,useSystemFonts:true});task.onPassword=(set,reason)=>{const value=prompt(reason===2?'비밀번호가 틀렸습니다. 다시 입력':'PDF 비밀번호');if(value===null)task.destroy();else set(value);};try{const pdf=await task.promise;return {kind:'pdf',pdf,pageCount:()=>pdf.numPages,free:()=>pdf.destroy().catch(log)};}catch(e){await task.destroy().catch(log);throw e;}}
$('openfile').onclick=()=>{if(busy||$('file').disabled)return;$('file').click();};
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||busy)return;busy=true;let candidate;try{if(f.size>100*1024*1024)throw Error('100MB 초과 문서');status('문서 분석 중');const bytes=new Uint8Array(await f.arrayBuffer());const identity=await fingerprint(bytes);const pdf=/\.pdf$/i.test(f.name)||new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-');if(!pdf&&!/\.hwpx?$/i.test(f.name))throw Error('HWP, HWPX, PDF만 지원합니다');if(!pdf&&!Doc)throw Error('한글 엔진 준비 미완료');candidate=pdf?await openPdf(bytes):new Doc(bytes);const count=candidate.pageCount();if(count<1||count>3000)throw Error('지원 페이지 범위 초과');const first=await renderNode(candidate,0);const notes=await readNotes(identity);cancelInk();generation++;observer?.disconnect();doc?.free();doc=candidate;candidate=null;n=count;p=0;setInkDocument(identity,f.name,notes);$('pages').replaceChildren();for(let i=0;i<n;i++){const b=document.createElement('button');b.textContent=(i+1)+'쪽';b.dataset.p=i;b.onclick=()=>go(i);$('pages').append(b)}build(first.ratio);vp.scrollTop=0;status('문서 열기 완료: '+n+'쪽 · '+(pdf?'PDF':'한글'))}catch(err){candidate?.free();status('열기 실패: '+err)}finally{busy=false}};
$('print').onclick=async()=>{if(!doc||busy)return;cancelInk();const answer=prompt('출력 페이지 범위 (예: 1-3)',`${p+1}-${p+1}`);if(!answer)return;const m=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(answer.trim());if(!m)return status('페이지 범위 오류');const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b>n||b<a||b-a>19)return status('출력 범위 오류 (최대 20쪽)');busy=true;printing=true;generation++;observer?.disconnect();try{const frag=document.createDocumentFragment();for(let i=a-1;i<b;i++){const div=document.createElement('div');div.className='printpage';const rendered=await renderNode(doc,i,2);div.append(rendered.node);attachInk(div,i,rendered.ratio,false);frag.append(div)}paper.replaceChildren(frag);await new Promise(resolve=>{window.addEventListener('afterprint',resolve,{once:true});window.print();})}catch(e){status('인쇄 실패: '+e)}finally{busy=false;printing=false;const old=p;build();go(old)}};

const fontAliases=new Map();let fontDB;
function mapFont(value){let s=String(value);for(const [name,alias] of [...fontAliases].sort((a,b)=>b[0].length-a[0].length)){const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');s=s.replace(new RegExp('(^|[ ,\"\'])'+escaped+'(?=$|[ ,\"\'])','gi'),(_,prefix)=>prefix+alias);}return s;}
function applyFonts(svg){for(const e of [svg,...svg.querySelectorAll('*')]){if(e.hasAttribute('font-family'))e.setAttribute('font-family',mapFont(e.getAttribute('font-family')));if(e.style?.fontFamily)e.style.fontFamily=mapFont(e.style.fontFamily);if(e.localName==='style')e.textContent=mapFont(e.textContent);}}
function openFonts(){return new Promise((res,rej)=>{const r=indexedDB.open('HWPViewerFonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('fonts',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);})}
function dbOp(mode,fn){return new Promise((res,rej)=>{const t=fontDB.transaction('fonts',mode),r=fn(t.objectStore('fonts'));t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);})}
function splitFonts(buf){const d=new DataView(buf);if(d.getUint32(0)!==0x74746366)return [buf];const count=d.getUint32(8);if(count>32)throw Error('TTC 글꼴 수 제한');const out=[];for(let i=0;i<count;i++){const off=d.getUint32(12+i*4),num=d.getUint16(off+4);let len=12+16*num;const tables=[];for(let j=0;j<num;j++){const pos=off+12+j*16,from=d.getUint32(pos+8),size=d.getUint32(pos+12);if(from+size>buf.byteLength)throw Error('손상된 TTC');tables.push({pos,from,size,to:len});len+=Math.ceil(size/4)*4;}const a=new Uint8Array(len),v=new DataView(a.buffer);a.set(new Uint8Array(buf,off,12));let head=-1;for(let j=0;j<num;j++){const t=tables[j],pos=12+j*16;a.set(new Uint8Array(buf,t.pos,16),pos);v.setUint32(pos+8,t.to);a.set(new Uint8Array(buf,t.from,t.size),t.to);if(v.getUint32(pos)===0x68656164)head=t.to;}if(head>=0){v.setUint32(head+8,0);let sum=0;for(let j=0;j<len;j+=4)sum=(sum+v.getUint32(j))>>>0;v.setUint32(head+8,(0xb1b0afba-sum)>>>0);}out.push(a.buffer);}return out;}
function names(buf){const d=new DataView(buf);let off=0;for(let j=0;j<d.getUint16(4);j++){const p=12+j*16;if(d.getUint32(p)===0x6e616d65){off=d.getUint32(p+8);break;}}if(!off)throw Error('글꼴 이름 없음');const a=new Set();let bold=false,italic=false;const count=d.getUint16(off+2),base=off+d.getUint16(off+4);for(let j=0;j<count;j++){const p=off+6+j*12,platform=d.getUint16(p),id=d.getUint16(p+6),len=d.getUint16(p+8),start=base+d.getUint16(p+10);if(![0,3].includes(platform)||start+len>buf.byteLength)continue;const val=new TextDecoder('utf-16be').decode(new Uint8Array(buf,start,len)).trim();if([1,4,6,16].includes(id)&&val)a.add(val);if([2,17].includes(id)){bold||=/bold|굵게/i.test(val);italic||=/italic|oblique|기울임/i.test(val);}}return {names:[...a],weight:bold?'700':'400',style:italic?'italic':'normal'};}
async function loadFace(r){const face=new FontFace(r.alias,r.buf,{weight:r.weight,style:r.style});await face.load();document.fonts.add(face);for(const name of r.names)fontAliases.set(name,r.alias);}
async function initFonts(){try{fontDB=await openFonts();for(const r of await dbOp('readonly',s=>s.getAll())){try{await loadFace(r)}catch(e){log('font: '+e)}}$('fontstatus').textContent='등록 글꼴 '+fontAliases.size+'개 이름';}catch(e){log('font DB: '+e);$('fontstatus').textContent='글꼴 저장소 오류';}}
$('fontfile').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(!fontDB||busy){status('글꼴 저장소 준비 중이거나 다른 작업 중입니다. 다시 시도하세요.');return;}busy=true;try{for(const f of files){if(f.size>50*1024*1024)throw Error('글꼴 50MB 제한');const raw=await f.arrayBuffer();if(raw.byteLength<12||![0x00010000,0x4f54544f,0x74746366,0x74727565].includes(new DataView(raw).getUint32(0)))throw Error('지원하지 않는 글꼴 형식: '+f.name+' (TTF/OTF/TTC 선택)');for(const buf of splitFonts(raw)){const info=names(buf);if(!info.names.length)throw Error('글꼴 이름 인식 실패');const family=info.names[0];const alias='HWPFont_'+Array.from(family).map(c=>c.codePointAt(0).toString(16)).join('_');const r={...info,alias,buf,id:alias+info.weight+info.style};await loadFace(r);await dbOp('readwrite',s=>s.put(r));}}$('fontstatus').textContent='등록 글꼴 '+fontAliases.size+'개 이름';status('글꼴 저장 완료 · 정확한 줄바꿈을 위해 문서를 다시 열어주세요');if(doc&&doc.kind!=='pdf'){const old=p;build((await renderNode(doc,0)).ratio);busy=false;go(old);}}catch(e){status('글꼴 추가 실패: '+e)}finally{busy=false}};

(async()=>{offline();await initFonts();$('file').disabled=false;$('openfile').disabled=false;try{const mod=await import('./vendor/rhwp.js');await mod.default({module_or_path:new URL('./vendor/rhwp_bg.wasm',import.meta.url)});Doc=mod.HwpDocument;engineReady=true;$('file').disabled=false;$('openfile').disabled=false;status('렌더링 엔진 준비 완료');offline()}catch(e){status('엔진 초기화 실패: '+e+' / Windows 준비 스크립트 실행 후 배포 필요')}})();

const release='1204';let updateBusy=false;
function updateProbe(w){return new Promise(resolve=>{if(!w)return resolve(null);const ch=new MessageChannel();const timer=setTimeout(()=>{ch.port1.close();resolve(null)},1500);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};w.postMessage({type:'HWP_VERSION'},[ch.port2])})}
async function checkUpdate(manual=false){if(updateBusy||!navigator.onLine)return;updateBusy=true;const label=$('updatestatus');try{const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();if(!/^\d+$/.test(v.version))throw Error('버전 정보 오류');if(v.version===release){label.textContent='최신 버전';return;}label.textContent='새 버전 '+v.label+' 저장 중';const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await reg.update();const until=Date.now()+600000;while(Date.now()<until){const d=await updateProbe(navigator.serviceWorker.controller);if(d?.ok&&d.version===v.version){label.textContent='업데이트 준비 완료';$('update').textContent='새 버전 적용';$('update').onclick=async()=>{if(busy)return;if(doc&&!confirm('열람 중인 문서를 닫고 업데이트하시겠습니까?'))return;await saveSerial;location.reload()};if(manual&&!doc&&!busy)location.reload();return;}await wait(1500);}throw Error('새 버전 준비 시간 초과');}catch(e){label.textContent='업데이트 확인 실패 · 기존 버전 유지';log('update: '+e);}finally{updateBusy=false;}}
$('update').onclick=()=>checkUpdate(true);window.addEventListener('online',()=>checkUpdate());document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});setTimeout(()=>checkUpdate(),3000);

// Local, vector-based annotations. No document or annotation bytes leave the device.
const INK_NS='http://www.w3.org/2000/svg', INK_FORMAT='hwp-viewer-notes', INK_MAX_BYTES=30*1024*1024;
const inkbar=$('inkbar'), inkstatus=$('inkstatus');
let inkMode='hand', inkDoc=null, inkPages={}, undoInk=[], redoInk=[], activeInk=null, fingerPan=null, readyExport=null, inkDBPromise=null, saveSerial=Promise.resolve(), saveEpoch=0;
let lastDrawingMode='pen',lastInkTap=null,eraserMode='part';
const inkSettings={pen:{color:'#d92332',width:3,opacity:100},marker:{color:'#ffdb24',width:21,opacity:35,shape:'text'},eraser:{color:'#d92332',width:18,opacity:100}};
const sayInk=s=>{
 inkstatus.textContent=s;$('inkstatusmessage').textContent=s;
 const b=$('inkstatusbutton');b.title=s;b.setAttribute('aria-label',s);
 const error=/실패|불가|오류/.test(s),wait=/저장 중|생성 중/.test(s),ok=/완료|불러옴/.test(s);
 b.dataset.state=error?'error':ok?'ok':'idle';
 $('inkstatusshort').textContent=error?'주의':wait?'진행\n중':ok?'완료':'상태';
 if(error&&!inkbar.hidden){openInkPopup('status');}
};
const cloneInk=x=>JSON.parse(JSON.stringify(x));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
async function fingerprint(bytes){
 if(!globalThis.crypto?.subtle)return null;
 try{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}catch{return null}
}
function inkDB(){
 if(!inkDBPromise)inkDBPromise=new Promise((resolve,reject)=>{
  const r=indexedDB.open('HWPViewerAnnotations',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('documents',{keyPath:'id'});
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();inkDBPromise=null};resolve(db)};
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('필기 저장소가 다른 창에서 사용 중'));
 }).catch(e=>{inkDBPromise=null;throw e});
 return inkDBPromise;
}
async function inkOp(mode,fn){
 const db=await inkDB();
 return new Promise((resolve,reject)=>{const tx=db.transaction('documents',mode),r=fn(tx.objectStore('documents'));tx.oncomplete=()=>resolve(r.result);tx.onabort=tx.onerror=()=>reject(tx.error||r.error||Error('저장소 오류'))});
}
async function readNotes(id){
 if(!id)return {pages:{},error:true};
 try{await saveSerial;return {pages:(await inkOp('readonly',s=>s.get(id)))?.pages||{},error:false}}
 catch(e){log('ink read: '+e);return {pages:{},error:true}}
}
function setInkDocument(id,name,notes){
 inkDoc={id,name,canSave:!!id&&!notes.error};inkPages=notes.pages;undoInk=[];redoInk=[];saveEpoch++;readyExport=null;$('inkdownload').hidden=true;
 sayInk(notes.error?'자동 저장 불가 · 필기 백업을 사용하세요':Object.values(inkPages).some(a=>a.length)?'기존 필기 불러옴':'필기 자동 저장 준비 완료');refreshInkControls();
}
function notePayload(){
 return {format:INK_FORMAT,version:1,document:{sha256:inkDoc.id,name:inkDoc.name,pageCount:n},pages:cloneInk(inkPages)};
}
function persistInk(){
 if(!inkDoc)return;
 if(!inkDoc.canSave){sayInk('자동 저장 불가 · 필기 백업을 사용하세요');return}
 const record={id:inkDoc.id,name:inkDoc.name,pages:cloneInk(inkPages),updatedAt:new Date().toISOString()},epoch=++saveEpoch;
 sayInk('필기 저장 중…');
 saveSerial=saveSerial.catch(()=>{}).then(()=>inkOp('readwrite',s=>s.put(record))).then(()=>{
  if(epoch===saveEpoch)sayInk('필기 자동 저장 완료');
 }).catch(e=>{log('ink save: '+e);if(epoch===saveEpoch)sayInk('필기 저장 실패 · 필기 백업을 저장하세요')});
}
function refreshInkControls(){
 $('inkundo').disabled=!undoInk.length;$('inkredo').disabled=!redoInk.length;
 for(const id of ['inkexport','inkimport','inkpdf'])$(id).disabled=!inkDoc;
}
function updateInkSettings(){
 let v=inkSettings[inkMode]||inkSettings.pen;
 $('inkcolor').value=v.color;$('inkwidth').value=v.width;$('inkwidthval').value=v.width;
 $('inkopacity').value=v.opacity;$('inkopacityval').value=v.opacity+'%';
 $('inkcolor').disabled=inkMode==='hand'||inkMode==='eraser';$('inkwidth').disabled=inkMode==='hand'||(inkMode==='eraser'&&eraserMode==='last');
 $('inkopacity').disabled=inkMode==='hand'||inkMode==='eraser';
 $('inkswatch').style.backgroundColor=v.color;$('inkcolorbutton').disabled=$('inkcolor').disabled;
 for(const b of document.querySelectorAll('[data-ink-color]'))b.setAttribute('aria-pressed',String(b.dataset.inkColor.toLowerCase()===v.color.toLowerCase()));
 $('inkmarkersettings').hidden=inkMode!=='marker';
 $('inkwidthbutton').disabled=$('inkwidth').disabled;$('inkopacitybutton').disabled=$('inkopacity').disabled;
}
function setInkMode(mode){
 closeInkPopup();cancelInk();lastInkTap=null;inkMode=mode;if(mode==='pen'||mode==='marker')lastDrawingMode=mode;
 for(const k of ['hand','pen','marker','eraser'])$('ink'+k).setAttribute('aria-pressed',String(mode===k));
 paper.classList.toggle('inking',!inkbar.hidden&&mode!=='hand'&&!printing);updateInkSettings();
}
function toggleInk(open){
 if(printing||busy)return;
 if(open===!inkbar.hidden)return;
 const old=vp.getBoundingClientRect();
 const anchor=doc?zoomAnchor(old.left+vp.clientWidth/2,old.top+vp.clientHeight/2):null;
 inkbar.hidden=!open;document.body.classList.toggle('ink-rail-open',open);
 for(const id of ['annotate','focusink'])$(id).setAttribute('aria-expanded',String(open));
 if(!open)setInkMode('hand');else setInkMode(doc?lastDrawingMode:'hand');
 layout();
 if(anchor){const r=vp.getBoundingClientRect();applyZoom(zoom,anchor,r.left+vp.clientWidth/2,r.top+vp.clientHeight/2)}
 if(!open)$(focusMode?'focusink':'annotate').focus({preventScroll:true});
}
function thisFocusInk(){$('focusink').hidden=!focusMode}
$('annotate').onclick=()=>toggleInk(inkbar.hidden);$('focusink').onclick=()=>toggleInk(inkbar.hidden);$('inkclose').onclick=()=>toggleInk(false);
$('inkhand').onclick=()=>setInkMode('hand');
function tapInkTool(tool,now=performance.now()){
 const last=lastInkTap;
 if(last&&last.tool===tool&&now-last.time<=350){
  lastInkTap=null;
  if(last.mode==='eraser')setInkMode(last.drawing);
  else {lastDrawingMode=last.mode==='pen'||last.mode==='marker'?last.mode:tool;setInkMode('eraser');}
  return;
 }
 const snapshot={tool,time:now,mode:inkMode,drawing:lastDrawingMode};
 setInkMode(tool);lastInkTap=snapshot;
}
for(const k of ['pen','marker'])$('ink'+k).onclick=()=>tapInkTool(k);
const markerModeHints={text:'글줄 가까이에서 시작하면 글자 중앙에 맞춰 수평으로 표시합니다. 글줄을 감지하지 못하면 시작 위치에서 수평으로 그립니다.',line:'시작 위치 높이를 유지하여 좌우 수평 직선으로 표시합니다.',free:'펜의 움직임을 그대로 따라 표시합니다.'};
function setMarkerShape(shape){
 if(!Object.prototype.hasOwnProperty.call(markerModeHints,shape))return;
 cancelInk();inkSettings.marker.shape=shape;
 for(const key of ['text','line','free'])$('inkmarker'+key).setAttribute('aria-checked',String(key===shape));
 $('inkmarkerhint').textContent=markerModeHints[shape];
}
for(const key of ['text','line','free'])$('inkmarker'+key).onclick=()=>setMarkerShape(key);

function setEraserMode(mode){
 eraserMode=mode;cancelInk();
 $('inkeraserlast').setAttribute('aria-checked',String(mode==='last'));
 $('inkeraserpart').setAttribute('aria-checked',String(mode==='part'));
 $('inkeraserhint').textContent=mode==='last'?'페이지를 한 번 터치하면 해당 페이지의 마지막 획을 지웁니다.':'지우개가 지나간 부분만 지워집니다.';
 updateInkSettings();
}
$('inkeraserlast').onclick=()=>setEraserMode('last');
$('inkeraserpart').onclick=()=>setEraserMode('part');
for(const b of document.querySelectorAll('[data-ink-color]'))b.onclick=()=>{if(inkMode==='pen'||inkMode==='marker'){inkSettings[inkMode].color=b.dataset.inkColor;updateInkSettings()}};

for(const [id,key] of [['inkcolor','color'],['inkwidth','width'],['inkopacity','opacity']])$(id).oninput=()=>{if(!inkSettings[inkMode])return;inkSettings[inkMode][key]=key==='color'?$(id).value:Number($(id).value);updateInkSettings()};
// Separate, fixed popover prevents the narrow scrolling rail from clipping controls.
let inkPopupKind=null;
const inkPop=$('inkpopup');
const inkPopupButtons={color:$('inkcolorbutton'),width:$('inkwidthbutton'),opacity:$('inkopacitybutton'),marker:$('inkmarkersettings'),eraser:$('inkeraser'),status:$('inkstatusbutton')};
function positionInkPopup(){
 if(!inkPopupKind||inkPop.hidden)return;
 const b=inkPopupButtons[inkPopupKind].getBoundingClientRect();
 const w=inkPop.offsetWidth,h=inkPop.offsetHeight;
 const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
 inkPop.style.left=Math.max(6,Math.min(vw-w-6,b.left-w-7))+'px';
 inkPop.style.top=Math.max(6,Math.min(vh-h-6,b.top+(b.height-h)/2))+'px';
}
function closeInkPopup(){
 if(!inkPopupKind)return;
 inkPopupKind=null;inkPop.hidden=true;
 for(const b of Object.values(inkPopupButtons))b.setAttribute('aria-expanded','false');
}
function openInkPopup(kind){
 if(inkbar.hidden||inkPopupButtons[kind].disabled)return;
 inkPopupKind=kind;$('inkpopheading').textContent=({color:'색상',width:'굵기 설정',opacity:'투명도 설정',marker:'형광펜 방식',eraser:'지우개 방식',status:'필기 상태'})[kind];
 for(const k of Object.keys(inkPopupButtons)){
  $('ink'+k+'panel').hidden=k!==kind;
  inkPopupButtons[k].setAttribute('aria-expanded',String(k===kind));
 }
 inkPop.hidden=false;positionInkPopup();
}
for(const [kind,b] of Object.entries(inkPopupButtons))b.onclick=()=>{if(inkPopupKind===kind){closeInkPopup();return}if(kind==='eraser'&&inkMode!=='eraser')setInkMode('eraser');openInkPopup(kind)};
$('inkpopclose').onclick=()=>{const b=inkPopupButtons[inkPopupKind];closeInkPopup();b?.focus({preventScroll:true})};
document.addEventListener('pointerdown',e=>{if(inkPopupKind&&!inkPop.contains(e.target)&&!Object.values(inkPopupButtons).some(b=>b.contains(e.target)))closeInkPopup()});
window.addEventListener('resize',positionInkPopup);inkbar.addEventListener('scroll',positionInkPopup,{passive:true});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&inkPopupKind){e.stopImmediatePropagation();closeInkPopup()}},true);
function inkEl(tag,attrs){const e=document.createElementNS(INK_NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e}
function strokeNode(stroke,ratio){
 const h=1000/ratio,pts=stroke.points;
 // A tiny extra segment makes a single tap a round dot.
 let d=pts.map(([x,y],i)=>(i?'L':'M')+(x*1000).toFixed(2)+' '+(y*h).toFixed(2)).join(' ');
 if(pts.length===1)d+=' l0.01 0';
 return inkEl('path',{d,fill:'none',stroke:stroke.color,'stroke-width':stroke.width,'stroke-opacity':stroke.opacity,'stroke-linecap':'round','stroke-linejoin':'round'});
}
function drawInkLayer(layer,page,ratio){
 const frag=document.createDocumentFragment();for(const s of inkPages[page]||[])frag.append(strokeNode(s,ratio));layer.replaceChildren(frag);
}
function attachInk(slot,i,ratio,interactive=true){
 const old=slot.querySelector(':scope > .inklayer');old?.remove();
 const layer=inkEl('svg',{class:'inklayer',viewBox:'0 0 1000 '+(1000/ratio),preserveAspectRatio:'none','aria-hidden':'true'});
 layer.dataset.ratio=ratio;layer.dataset.page=i;drawInkLayer(layer,i,ratio);slot.append(layer);
 if(interactive){layer.addEventListener('pointerdown',inkDown);layer.addEventListener('pointermove',inkMove);layer.addEventListener('pointerup',inkUp);layer.addEventListener('pointercancel',inkCancel);layer.addEventListener('lostpointercapture',inkCancel)}
 return layer;
}
function refreshInkPage(i){
 const layer=slots[i]?.querySelector(':scope > .inklayer');if(layer)drawInkLayer(layer,i,Number(layer.dataset.ratio));
}
function recordInk(i,before,after){
 readyExport=null;$('inkdownload').hidden=true;inkPages[i]=after;if(!after.length)delete inkPages[i];
 undoInk.push({page:i,before,after});if(undoInk.length>100)undoInk.shift();redoInk=[];refreshInkPage(i);refreshInkControls();persistInk();
}
function applyHistory(from,to,redo){
 if(busy||activeInk||!from.length)return;const a=from.pop();const value=redo?a.after:a.before;
 readyExport=null;$('inkdownload').hidden=true;inkPages[a.page]=value;if(!value.length)delete inkPages[a.page];to.push(a);refreshInkPage(a.page);refreshInkControls();persistInk();
}
$('inkundo').onclick=()=>applyHistory(undoInk,redoInk,false);$('inkredo').onclick=()=>applyHistory(redoInk,undoInk,true);
function inkPoint(e,layer){const r=layer.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)]}
// Erase a swept capsule from each vector stroke, retaining the unaffected pieces.
const inkStrokeId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const dot2=(a,b)=>a[0]*b[0]+a[1]*b[1];
const sub2=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const at2=(a,d,t)=>[a[0]+d[0]*t,a[1]+d[1]*t];
function intervalInsideCircle(a,d,c,r){
 const m=sub2(a,c),aa=dot2(d,d),bb=dot2(m,d),cc=dot2(m,m)-r*r;
 if(aa<1e-14)return cc<=0?[0,1]:null;
 const disc=bb*bb-aa*cc;if(disc<0)return null;
 const root=Math.sqrt(Math.max(0,disc)),lo=Math.max(0,(-bb-root)/aa),hi=Math.min(1,(-bb+root)/aa);
 return lo<=hi?[lo,hi]:null;
}
function restrictInterval(iv,o,k,min,max){
 if(Math.abs(k)<1e-12)return o>=min&&o<=max?iv:null;
 let a=(min-o)/k,b=(max-o)/k;if(a>b)[a,b]=[b,a];
 const lo=Math.max(iv[0],a),hi=Math.min(iv[1],b);return lo<=hi?[lo,hi]:null;
}
function capsuleInterval(a,b,c,e,r){
 const d=sub2(b,a),v=sub2(e,c),len=Math.hypot(...v),out=[];
 for(const center of len<1e-10?[c]:[c,e]){const hit=intervalInsideCircle(a,d,center,r);if(hit)out.push(hit)}
 if(len>1e-10){
  const u=[v[0]/len,v[1]/len],n=[-u[1],u[0]],q=sub2(a,c);
  let iv=restrictInterval([0,1],dot2(q,u),dot2(d,u),0,len);
  if(iv)iv=restrictInterval(iv,dot2(q,n),dot2(d,n),-r,r);
  if(iv)out.push(iv);
 }
 // A capsule is convex, hence its intersection with a segment is a single interval.
 if(!out.length)return null;return [Math.min(...out.map(i=>i[0])),Math.max(...out.map(i=>i[1]))];
}
function clipInkStroke(stroke,from,to,ratio,radius){
 const scaleY=1000/ratio,metric=p=>[p[0]*1000,p[1]*scaleY],norm=p=>[clamp(p[0]/1000,0,1),clamp(p[1]/scaleY,0,1)];
 const c=metric(from),e=metric(to),r=radius+stroke.width/2,pts=stroke.points;
 if(pts.length===1){const a=metric(pts[0]);return capsuleInterval(a,a,c,e,r)?[]:[stroke]}
 const pieces=[];let piece=[],changed=false;
 function emit(p){const n=norm(p),last=piece[piece.length-1];if(!last||Math.hypot(n[0]-last[0],n[1]-last[1])>1e-10)piece.push(n)}
 function flush(){if(piece.length){pieces.push(piece);piece=[]}}
 for(let i=1;i<pts.length;i++){
  const a=metric(pts[i-1]),b=metric(pts[i]),d=sub2(b,a);
  let h=null;
  if(Math.max(a[0],b[0])>=Math.min(c[0],e[0])-r&&Math.min(a[0],b[0])<=Math.max(c[0],e[0])+r&&Math.max(a[1],b[1])>=Math.min(c[1],e[1])-r&&Math.min(a[1],b[1])<=Math.max(c[1],e[1])+r)h=capsuleInterval(a,b,c,e,r);
  if(!h){emit(a);emit(b);continue}
  changed=true;
  if(h[0]>1e-10){emit(a);emit(at2(a,d,h[0]))}
  flush();
  if(h[1]<1-1e-10){emit(at2(a,d,h[1]));emit(b)}
 }
 flush();if(!changed)return [stroke];
 const id=stroke.strokeId||inkStrokeId();return pieces.filter(p=>p.length>0).map(points=>({...stroke,strokeId:id,points}));
}
function eraseAt(a,pt){
 if(a.eraseMode==='last'){
  if(a.erasedOnce)return;a.erasedOnce=true;
  if(!a.after.length)return;
  const last=a.after[a.after.length-1];a.after=last.strokeId?a.after.filter(s=>s.strokeId!==last.strokeId):a.after.slice(0,-1);a.changed=true;
 }else{
  const from=a.lastErasePoint||pt;a.lastErasePoint=pt;
  const next=[];let changed=false;
  for(const s of a.after){const pieces=clipInkStroke(s,from,pt,a.ratio,inkSettings.eraser.width/2);if(pieces.length!==1||pieces[0]!==s)changed=true;for(const piece of pieces)next.push(piece)}
  if(!changed)return;a.after=next;a.changed=true;
 }
 const frag=document.createDocumentFragment();for(const s of a.after)frag.append(strokeNode(s,a.ratio));a.layer.replaceChildren(frag);
}
// Text geometry is only used to position a horizontal annotation; it is not stored.
const pdfTextRects=new WeakMap();
function matrixProduct(a,b){
 return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
}
function pdfItemRect(item,styles,base){
 if(!item?.str?.trim()||!Array.isArray(item.transform)||item.transform.length!==6||!Number.isFinite(item.width)||item.width<=0)return null;
 const t=matrixProduct(base.transform,item.transform);
 if(!t.every(Number.isFinite)||t[0]<=0||Math.abs(t[1])>Math.abs(t[0])*.12)return null;
 const h=Math.hypot(t[2],t[3]),style=styles[item.fontName]||{};
 const asc=Number.isFinite(style.ascent)?clamp(style.ascent,.1,1.5):.8;
 const desc=Number.isFinite(style.descent)?clamp(style.descent,-1,0):-.2;
 const x=t[4],y=t[5],w=item.width*Math.hypot(base.transform[0],base.transform[1]);
 if(!h||!w||!base.width||!base.height)return null;
 return {x0:x/base.width,x1:(x+w)/base.width,y0:(y-h*asc)/base.height,y1:(y-h*desc)/base.height};
}
async function loadPdfTextRects(layer,pdfPage,base){
 try{
  const content=await pdfPage.getTextContent();if(!layer.isConnected)return;
  const rects=[];for(const item of content.items){const r=pdfItemRect(item,content.styles||{},base);if(r)rects.push(r);if(rects.length>=12000)break}
  pdfTextRects.set(layer,rects);
 }catch(e){log('marker text: '+e)}
}
function hwpTextRects(layer){
 const svg=layer.parentElement?.querySelector(':scope > svg:not(.inklayer)');if(!svg)return [];
 const page=layer.getBoundingClientRect();if(!page.width||!page.height)return [];
 const result=[];
 for(const t of svg.querySelectorAll('text,tspan')){
  if(t.querySelector('tspan')||!t.textContent.trim()||t.closest('defs,clipPath,mask,pattern'))continue;
  const r=t.getBoundingClientRect();if(r.width<=0||r.height<=0||r.height>page.height*.15)continue;
  // Ignore steeply rotated/vertical text instead of forcing a wrong alignment.
  const m=t.getScreenCTM?.();if(m&&Math.abs(m.b)>Math.abs(m.a)*.12)continue;
  result.push({x0:(r.left-page.left)/page.width,x1:(r.right-page.left)/page.width,y0:(r.top-page.top)/page.height,y1:(r.bottom-page.top)/page.height});
  if(result.length>=12000)break;
 }
 return result;
}
function nearestMarkerY(point,rects,w,h){
 const [x,y]=point;let best=Infinity,center=y;
 for(const r of rects){
  if(![r.x0,r.x1,r.y0,r.y1].every(Number.isFinite)||r.y1<=r.y0||r.x1<=r.x0)continue;
  const cx=(r.y0+r.y1)/2,dx=Math.max(0,r.x0-x,x-r.x1)*w,dy=Math.abs(y-cx)*h,rh=(r.y1-r.y0)*h;
  if(dx>12||dy>rh/2+4)continue;
  const cost=dy+dx*.6;if(cost<best){best=cost;center=clamp(cx,0,1)}
 }
 return center;
}
function markerStart(layer,pt,shape){
 if(shape!=='text')return pt.slice();
 const {width,height}=layer.getBoundingClientRect();
 try{const rects=doc?.kind==='pdf'?(pdfTextRects.get(layer)||[]):hwpTextRects(layer);return [pt[0],nearestMarkerY(pt,rects,width,height)]}catch(e){log('marker alignment: '+e);return pt.slice()}
}
function updateStraightMarker(stroke,start,end){
 // Replace the endpoint rather than recording every pointer sample.
 stroke.points=Math.abs(end[0]-start[0])<.00025?[start.slice()]:[start.slice(),[end[0],start[1]]];
}
function inkDown(e){
 if(inkPopupKind){closeInkPopup();return}
 if(!inkDoc||busy||printing||inkMode==='hand'||pinch||e.button!==0)return;
 lastInkTap=null;
 if(e.pointerType==='touch'&&!e.isPrimary){cancelInk();fingerPan=null;return}
 if(activeInk||fingerPan)return;
 const layer=e.currentTarget;
 if(e.pointerType==='touch'&&!$('inkfinger').checked){
  fingerPan={id:e.pointerId,x:e.clientX,y:e.clientY,left:vp.scrollLeft,top:vp.scrollTop};layer.setPointerCapture(e.pointerId);return;
 }
 e.preventDefault();layer.setPointerCapture(e.pointerId);
 const page=Number(layer.dataset.page),ratio=Number(layer.dataset.ratio),before=inkPages[page]||[],pt=inkPoint(e,layer);
 activeInk={id:e.pointerId,page,ratio,layer,before,after:before,mode:inkMode,eraseMode:eraserMode,changed:false};
 if(inkMode==='eraser'){eraseAt(activeInk,pt);return}
 if(before.length>=10000){activeInk=null;sayInk('페이지 필기 획 수 제한');return}
 const settings=inkSettings[inkMode],shape=inkMode==='marker'?settings.shape:'free';
 const start=shape==='free'?pt:markerStart(layer,pt,shape);
 const stroke={strokeId:inkStrokeId(),color:settings.color,width:settings.width,opacity:settings.opacity/100,points:[start]};
 activeInk.markerShape=shape;activeInk.startPoint=start;activeInk.stroke=stroke;activeInk.node=strokeNode(stroke,ratio);layer.append(activeInk.node);
}
function inkMove(e){
 if(fingerPan?.id===e.pointerId){if(!pinch){vp.scrollLeft=fingerPan.left+fingerPan.x-e.clientX;vp.scrollTop=fingerPan.top+fingerPan.y-e.clientY}return}
 const a=activeInk;if(!a||a.id!==e.pointerId||pinch)return;e.preventDefault();
 if(a.stroke&&a.markerShape!=='free'){
  updateStraightMarker(a.stroke,a.startPoint,inkPoint(e,a.layer));a.node.setAttribute('d',strokeNode(a.stroke,a.ratio).getAttribute('d'));return;
 }
 const samples=e.getCoalescedEvents?.()||[];for(const ev of samples.length?samples:[e]){
  const pt=inkPoint(ev,a.layer);
  if(a.mode==='eraser'){eraseAt(a,pt);continue}
  const points=a.stroke.points,last=points[points.length-1];if(points.length<20000&&Math.hypot(pt[0]-last[0],pt[1]-last[1])>.00025)points.push(pt);
 }
 if(a.stroke)a.node.setAttribute('d',strokeNode(a.stroke,a.ratio).getAttribute('d'));
}
function inkUp(e){
 if(fingerPan?.id===e.pointerId){fingerPan=null;return}
 const a=activeInk;if(!a||a.id!==e.pointerId)return;inkMove(e);activeInk=null;
 if(a.stroke)recordInk(a.page,a.before,[...a.before,a.stroke]);else if(a.changed)recordInk(a.page,a.before,a.after);else refreshInkPage(a.page);
}
function cancelInk(){const a=activeInk;activeInk=null;if(a)refreshInkPage(a.page)}
function inkCancel(e){if(fingerPan?.id===e.pointerId)fingerPan=null;if(activeInk?.id===e.pointerId)cancelInk()}
function setDownload(blob,name){
 readyExport={blob,name};$('inkdownload').hidden=false;requestAnimationFrame(()=>{const b=$('inkdownload');if(!inkbar.hidden&&b.getBoundingClientRect().bottom>inkbar.getBoundingClientRect().bottom)inkbar.scrollTop=inkbar.scrollHeight});
}
$('inkdownload').onclick=async()=>{
 if(!readyExport)return;const {blob,name}=readyExport;const file=new File([blob],name,{type:blob.type});
 if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return;log('share: '+e)}}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
};
const inkBase=()=>inkDoc.name.replace(/\.[^.]+$/,'');
$('inkexport').onclick=()=>{if(!inkDoc||busy)return;setDownload(new Blob([JSON.stringify(notePayload())],{type:'application/json'}),inkBase()+'.hwpnote');sayInk('필기 백업 준비 완료 · 저장 / 공유를 누르세요')};
$('inkimport').onclick=()=>{if(inkDoc&&!busy)$('inkfile').click()};
function validatedNotes(data){
 if(!data||data.format!==INK_FORMAT||data.version!==1||!data.document||!inkDoc.id||data.document.sha256!==inkDoc.id||data.document.pageCount!==n)throw Error('현재 원본과 일치하는 필기 백업이 아닙니다');
 if(!data.pages||typeof data.pages!=='object'||Array.isArray(data.pages))throw Error('필기 페이지 형식 오류');
 const out={};let count=0,strokes=0;
 for(const [k,v] of Object.entries(data.pages)){
  if(!/^\d+$/.test(k)||String(Number(k))!==k||Number(k)>=n||!Array.isArray(v))throw Error('페이지 번호 오류');
  strokes+=v.length;if(strokes>50000||v.length>10000)throw Error('필기 획 수 제한');out[k]=v.map(s=>{
   if(!s||!/^#[0-9a-f]{6}$/i.test(s.color)||!Number.isFinite(s.width)||s.width<1||s.width>35||!Number.isFinite(s.opacity)||s.opacity<.1||s.opacity>1||!Array.isArray(s.points)||!s.points.length||s.points.length>20000)throw Error('필기 데이터 오류');
   count+=s.points.length;if(count>1000000)throw Error('필기 백업 크기 제한');
   return {...(typeof s.strokeId==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(s.strokeId)?{strokeId:s.strokeId}:{}),color:s.color,width:s.width,opacity:s.opacity,points:s.points.map(pt=>{if(!Array.isArray(pt)||pt.length!==2||pt.some(x=>!Number.isFinite(x)||x<0||x>1))throw Error('좌표 오류');return pt})};
  });
 }
 return out;
}
$('inkfile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||!inkDoc||busy)return;busy=true;
 try{if(f.size>INK_MAX_BYTES)throw Error('필기 백업 30MB 제한');const restored=validatedNotes(JSON.parse(await f.text()));if(Object.values(inkPages).some(a=>a.length)&&!confirm('현재 필기를 백업 파일의 필기로 교체할까요?'))return;cancelInk();readyExport=null;$('inkdownload').hidden=true;inkPages=restored;undoInk=[];redoInk=[];slots.forEach((_,i)=>refreshInkPage(i));refreshInkControls();persistInk();}catch(err){sayInk('필기 복원 실패: '+err.message)}finally{busy=false}
};
refreshInkControls();updateInkSettings();

// Standalone PDF export: raster pages with vector-generated ink composited locally.
// PDF input keeps its original page dimensions; HWP uses A4-width proportional pages.
function canvasInk(context,i,ratio,w,h){
 context.save();context.scale(w/1000,h/(1000/ratio));
 for(const s of inkPages[i]||[]){
  context.globalAlpha=s.opacity;context.strokeStyle=s.color;context.lineWidth=s.width;context.lineJoin='round';context.lineCap='round';context.beginPath();
  s.points.forEach(([x,y],idx)=>{if(idx)context.lineTo(x*1000,y*1000/ratio);else context.moveTo(x*1000,y*1000/ratio)});
  if(s.points.length===1){const [x,y]=s.points[0];context.lineTo(x*1000+.01,y*1000/ratio)}
  context.stroke();
 }
 context.restore();
}
const encodeBytes=new TextEncoder();
function base64Buffer(buf){let result='';const a=new Uint8Array(buf);for(let i=0;i<a.length;i+=24576)result+=btoa(String.fromCharCode(...a.subarray(i,i+24576)));return result}
async function svgImage(svg){
 // SVG-as-image cannot access document fonts; embed only the imported families used.
 const copy=svg.cloneNode(true);copy.setAttribute('xmlns',INK_NS);
 const v=svg.viewBox.baseVal;if(v.width&&v.height){copy.setAttribute('width',v.width);copy.setAttribute('height',v.height)}
 if(fontDB&&fontAliases.size){
  const xml=new XMLSerializer().serializeToString(copy),rules=[];
  for(const f of await dbOp('readonly',s=>s.getAll()))if(xml.includes(f.alias)){
   const bytes=new DataView(f.buf),otf=bytes.getUint32(0)===0x4f54544f;
   rules.push('@font-face{font-family:'+f.alias+';font-weight:'+f.weight+';font-style:'+f.style+';src:url(data:font/'+(otf?'otf':'ttf')+';base64,'+base64Buffer(f.buf)+')}');
  }
  if(rules.length){const style=inkEl('style',{});style.textContent=rules.join('\n');copy.prepend(style)}
 }
 const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(copy));
 const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('한글 페이지 이미지 변환 실패 · PDF / 인쇄를 이용하세요'));image.src=src});return image;
}
async function rasterExport(i){
 const rendered=await renderNode(doc,i,2),ratio=rendered.ratio;
 let width=Math.min(1600,Math.floor(Math.sqrt(3200000*ratio))),height=Math.max(1,Math.round(width/ratio));
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const c=canvas.getContext('2d',{alpha:false});c.fillStyle='white';c.fillRect(0,0,width,height);
 const source=doc.kind==='pdf'?rendered.node:await svgImage(rendered.node);c.drawImage(source,0,0,width,height);canvasInk(c,i,ratio,width,height);
 const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF 이미지 저장 실패')),'image/jpeg',.94));
 canvas.width=1;canvas.height=1;
 if(doc.kind==='pdf'){rendered.node.width=1;rendered.node.height=1;const v=(await doc.pdf.getPage(i+1)).getViewport({scale:1});return {bytes:jpeg,w:width,h:height,pw:v.width,ph:v.height}}
 const pw=ratio>1?841.89:595.28;return {bytes:jpeg,w:width,h:height,pw,ph:pw/ratio};
}
function pdfFromImages(images){
 const chunks=[],offsets=[0];let size=0;
 function add(s){const b=typeof s==='string'?encodeBytes.encode(s):s;chunks.push(b);size+=b.size??b.byteLength}
 function obj(id,parts){offsets[id]=size;add(id+' 0 obj\n');for(const part of parts)add(part);add('\nendobj\n')}
 add('%PDF-1.4\n%HWPViewer\n');
 obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 obj(2,['<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>']);
 images.forEach((im,i)=>{const id=3+i*3,pw=im.pw.toFixed(3),ph=im.ph.toFixed(3),content='q\n'+pw+' 0 0 '+ph+' 0 0 cm\n/Im0 Do\nQ\n';
  obj(id,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw+' '+ph+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>']);
  obj(id+1,['<< /Type /XObject /Subtype /Image /Width '+im.w+' /Height '+im.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.bytes.size+' >>\nstream\n',im.bytes,'\nendstream']);
  obj(id+2,['<< /Length '+encodeBytes.encode(content).byteLength+' >>\nstream\n',content,'endstream']);
 });
 const xref=size;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'});
}
$('inkpdf').onclick=async()=>{
 if(!doc||!inkDoc||busy)return;
 const answer=prompt('저장할 페이지 범위 (최대 20쪽)',n<=20?'1-'+n:String(p+1));if(!answer)return;
 const match=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(answer.trim());if(!match){sayInk('페이지 범위 오류');return}
 const a=Number(match[1]),b=Number(match[2]||match[1]);if(a<1||b>n||b<a||b-a>19){sayInk('페이지 범위 오류 · 최대 20쪽');return}
 cancelInk();busy=true;let images=[];
 try{for(let i=a-1;i<b;i++){sayInk('PDF 생성 중 '+(i-a+2)+'/'+(b-a+1));images.push(await rasterExport(i))}
  setDownload(pdfFromImages(images),inkBase()+'_필기본'+(a===1&&b===n?'':'_'+a+'-'+b)+'.pdf');sayInk('PDF 준비 완료 · 저장 / 공유를 누르세요');
 }catch(e){sayInk('PDF 저장 실패: '+e.message+' · PDF / 인쇄도 이용할 수 있습니다');log(e)}finally{images=[];busy=false}
};
