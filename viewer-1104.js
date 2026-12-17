const $=id=>document.getElementById(id);const logs=[];let doc=null,Doc=null,p=0,n=0,zoom=1,busy=false;const log=(s)=>{logs.push(new Date().toISOString()+' '+String(s));if(logs.length>50)logs.shift()};const status=s=>{$('status').textContent=s;log(s)};window.addEventListener('error',e=>log('JS: '+(e.message||'resource error')+' '+(e.filename||e.target?.src||'unknown')+':'+(e.lineno||0)));window.addEventListener('unhandledrejection',e=>log('Promise: '+String(e.reason)));let ctx=document.createElement('canvas').getContext('2d');globalThis.measureTextWidth=(font,text)=>{ctx.font=mapFont(font);return ctx.measureText(text).width};
let checking=false, engineReady=false;
const offlineLabel=s=>{$('offline').textContent=s;log(s)};
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
async function probe(){const w=navigator.serviceWorker.controller;if(!w)return null;return new Promise(resolve=>{const ch=new MessageChannel();const timer=setTimeout(()=>{ch.port1.close();resolve(null)},2000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};w.postMessage({type:'CHECK1104'},[ch.port2])})}
async function offline(){if(checking)return;checking=true;try{if(!navigator.serviceWorker)throw Error('Service Worker 미지원');offlineLabel('오프라인 검사 중');let reg; if(navigator.onLine){reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});reg.update().catch(e=>log('update: '+e));}else reg=await navigator.serviceWorker.getRegistration();if(!reg)throw Error('오프라인 설치 기록 없음');const end=Date.now()+600000;while(Date.now()<end){const d=await probe();if(d&&d.version==='1104'&&d.ok){if(engineReady){offlineLabel('오프라인 준비 완료 ('+d.count+'/'+d.count+')');navigator.serviceWorker.controller?.postMessage({type:'HWP_PRUNE',version:'1104'});return}offlineLabel('캐시 완료 · 엔진 초기화 확인 중');}else if(!navigator.onLine){throw Error('오프라인 캐시 또는 제어 미완료');}else{const installing=reg.installing;if(installing&&installing.state==='redundant')throw Error('오프라인 설치 실패 · 인터넷 연결 후 다시 실행하세요');}await wait(1200)}throw Error('10분 내 설치 완료되지 않음');}catch(e){offlineLabel('오프라인 미완료: '+e.message);log('SW: '+e)}finally{checking=false}}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.version!=='1104')return;const s=e.data.error?'저장 실패: '+e.data.error:'오프라인 저장 '+e.data.done+'/'+e.data.total+' '+e.data.file;offlineLabel(s);});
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
 return {node:canvas,ratio:base.width/base.height};
}
async function paint(i){const slot=slots[i], d=doc, g=generation;if(!slot||slot.dataset.loaded||slot.dataset.pending)return;slot.dataset.pending='1';try{const result=await renderNode(d,i,slot.clientWidth/600*(devicePixelRatio||1));if(g!==generation||d!==doc||!slot.isConnected)return;slot.replaceChildren(result.node);slot.dataset.loaded='1';slot.style.aspectRatio=String(result.ratio);}catch(e){if(g===generation){slot.textContent='페이지 렌더링 실패: '+e;log(e);}}finally{delete slot.dataset.pending;}}
function layout(){paper.classList.toggle('two-page',columns===2);const w=Math.max(100,vp.clientWidth-(focusMode?0:28));paper.style.width=Math.round(w*zoom)+'px';paper.style.gridTemplateColumns=`repeat(${columns},minmax(0,1fr))`;}
function build(ratio=.707){generation++;observer?.disconnect();slots=[];paper.replaceChildren();const frag=document.createDocumentFragment();for(let i=0;i<n;i++){const slot=document.createElement('div');slot.className='page-slot';slot.style.aspectRatio=String(ratio);slot.textContent=(i+1)+'쪽';slots.push(slot);frag.append(slot);}paper.append(frag);layout();observer=new IntersectionObserver(entries=>{if(printing)return;for(const e of entries){const i=Number(e.target.dataset.index);if(e.isIntersecting)paint(i);else if(Math.abs(i-p)>6&&e.target.dataset.loaded){e.target.replaceChildren(document.createTextNode((i+1)+'쪽'));delete e.target.dataset.loaded;}}},{root:vp,rootMargin:'500px 0px'});slots.forEach((slot,i)=>{slot.dataset.index=i;observer.observe(slot)});paint(0);if(columns===2&&n>1)paint(1);sync();}
function go(i){if(!doc||busy)return;p=Math.max(0,Math.min(n-1,i||0));paint(p);slots[p]?.scrollIntoView({block:'start',inline:'nearest'});sync();}
$('viewmode').onchange=()=>{const old=p;columns=Number($('viewmode').value);layout();if(doc)go(old);};
// In-app distraction-free mode, including iPad standalone web apps.
const pageList=$('pages'), togglePages=$('togglepages'), exitFocus=$('exitfocus');
let focusMode=false;
function setFocusMode(enabled){
 if(!!enabled===focusMode||printing||busy)return;
 const old=vp.getBoundingClientRect();
 const anchor=doc?zoomAnchor(old.left+vp.clientWidth/2,old.top+vp.clientHeight/2):null;
 focusMode=!!enabled;
 document.body.classList.toggle('focus-mode',focusMode);
 pageList.hidden=focusMode;
 exitFocus.hidden=!focusMode;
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
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||busy)return;busy=true;let candidate;try{if(f.size>100*1024*1024)throw Error('100MB 초과 문서');status('문서 분석 중');const bytes=new Uint8Array(await f.arrayBuffer());const pdf=/\.pdf$/i.test(f.name)||new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-');if(!pdf&&!/\.hwpx?$/i.test(f.name))throw Error('HWP, HWPX, PDF만 지원합니다');if(!pdf&&!Doc)throw Error('한글 엔진 준비 미완료');candidate=pdf?await openPdf(bytes):new Doc(bytes);const count=candidate.pageCount();if(count<1||count>3000)throw Error('지원 페이지 범위 초과');const first=await renderNode(candidate,0);generation++;observer?.disconnect();doc?.free();doc=candidate;candidate=null;n=count;p=0;$('pages').replaceChildren();for(let i=0;i<n;i++){const b=document.createElement('button');b.textContent=(i+1)+'쪽';b.dataset.p=i;b.onclick=()=>go(i);$('pages').append(b)}build(first.ratio);vp.scrollTop=0;status('문서 열기 완료: '+n+'쪽 · '+(pdf?'PDF':'한글'))}catch(err){candidate?.free();status('열기 실패: '+err)}finally{busy=false}};
$('print').onclick=async()=>{if(!doc||busy)return;const answer=prompt('출력 페이지 범위 (예: 1-3)',`${p+1}-${p+1}`);if(!answer)return;const m=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(answer.trim());if(!m)return status('페이지 범위 오류');const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b>n||b<a||b-a>19)return status('출력 범위 오류 (최대 20쪽)');busy=true;printing=true;generation++;observer?.disconnect();try{const frag=document.createDocumentFragment();for(let i=a-1;i<b;i++){const div=document.createElement('div');div.className='printpage';div.append((await renderNode(doc,i,2)).node);frag.append(div)}paper.replaceChildren(frag);await new Promise(resolve=>{window.addEventListener('afterprint',resolve,{once:true});window.print();})}catch(e){status('인쇄 실패: '+e)}finally{busy=false;printing=false;const old=p;build();go(old)}};

const fontAliases=new Map();let fontDB;
function mapFont(value){let s=String(value);for(const [name,alias] of [...fontAliases].sort((a,b)=>b[0].length-a[0].length)){const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');s=s.replace(new RegExp('(^|[ ,\"\'])'+escaped+'(?=$|[ ,\"\'])','gi'),(_,prefix)=>prefix+alias);}return s;}
function applyFonts(svg){for(const e of [svg,...svg.querySelectorAll('*')]){if(e.hasAttribute('font-family'))e.setAttribute('font-family',mapFont(e.getAttribute('font-family')));if(e.style?.fontFamily)e.style.fontFamily=mapFont(e.style.fontFamily);if(e.localName==='style')e.textContent=mapFont(e.textContent);}}
function openFonts(){return new Promise((res,rej)=>{const r=indexedDB.open('HWPViewerFonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('fonts',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);})}
function dbOp(mode,fn){return new Promise((res,rej)=>{const t=fontDB.transaction('fonts',mode),r=fn(t.objectStore('fonts'));t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);})}
function splitFonts(buf){const d=new DataView(buf);if(d.getUint32(0)!==0x74746366)return [buf];const count=d.getUint32(8);if(count>32)throw Error('TTC 글꼴 수 제한');const out=[];for(let i=0;i<count;i++){const off=d.getUint32(12+i*4),num=d.getUint16(off+4);let len=12+16*num;const tables=[];for(let j=0;j<num;j++){const pos=off+12+j*16,from=d.getUint32(pos+8),size=d.getUint32(pos+12);if(from+size>buf.byteLength)throw Error('손상된 TTC');tables.push({pos,from,size,to:len});len+=Math.ceil(size/4)*4;}const a=new Uint8Array(len),v=new DataView(a.buffer);a.set(new Uint8Array(buf,off,12));let head=-1;for(let j=0;j<num;j++){const t=tables[j],pos=12+j*16;a.set(new Uint8Array(buf,t.pos,16),pos);v.setUint32(pos+8,t.to);a.set(new Uint8Array(buf,t.from,t.size),t.to);if(v.getUint32(pos)===0x68656164)head=t.to;}if(head>=0){v.setUint32(head+8,0);let sum=0;for(let j=0;j<len;j+=4)sum=(sum+v.getUint32(j))>>>0;v.setUint32(head+8,(0xb1b0afba-sum)>>>0);}out.push(a.buffer);}return out;}
function names(buf){const d=new DataView(buf);let off=0;for(let j=0;j<d.getUint16(4);j++){const p=12+j*16;if(d.getUint32(p)===0x6e616d65){off=d.getUint32(p+8);break;}}if(!off)throw Error('글꼴 이름 없음');const a=new Set();let bold=false,italic=false;const count=d.getUint16(off+2),base=off+d.getUint16(off+4);for(let j=0;j<count;j++){const p=off+6+j*12,platform=d.getUint16(p),id=d.getUint16(p+6),len=d.getUint16(p+8),start=base+d.getUint16(p+10);if(![0,3].includes(platform)||start+len>buf.byteLength)continue;const val=new TextDecoder('utf-16be').decode(new Uint8Array(buf,start,len)).trim();if([1,4,6,16].includes(id)&&val)a.add(val);if([2,17].includes(id)){bold||=/bold|굵게/i.test(val);italic||=/italic|oblique|기울임/i.test(val);}}return {names:[...a],weight:bold?'700':'400',style:italic?'italic':'normal'};}
async function loadFace(r){const face=new FontFace(r.alias,r.buf,{weight:r.weight,style:r.style});await face.load();document.fonts.add(face);for(const name of r.names)fontAliases.set(name,r.alias);}
async function initFonts(){try{fontDB=await openFonts();for(const r of await dbOp('readonly',s=>s.getAll())){try{await loadFace(r)}catch(e){log('font: '+e)}}$('fontstatus').textContent='등록 글꼴 '+fontAliases.size+'개 이름';}catch(e){log('font DB: '+e);$('fontstatus').textContent='글꼴 저장소 오류';}}
$('fontfile').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(!fontDB||busy){status('글꼴 저장소 준비 중이거나 다른 작업 중입니다. 다시 시도하세요.');return;}busy=true;try{for(const f of files){if(f.size>50*1024*1024)throw Error('글꼴 50MB 제한');const raw=await f.arrayBuffer();if(raw.byteLength<12||![0x00011040,0x4f54544f,0x74746366,0x74727565].includes(new DataView(raw).getUint32(0)))throw Error('지원하지 않는 글꼴 형식: '+f.name+' (TTF/OTF/TTC 선택)');for(const buf of splitFonts(raw)){const info=names(buf);if(!info.names.length)throw Error('글꼴 이름 인식 실패');const family=info.names[0];const alias='HWPFont_'+Array.from(family).map(c=>c.codePointAt(0).toString(16)).join('_');const r={...info,alias,buf,id:alias+info.weight+info.style};await loadFace(r);await dbOp('readwrite',s=>s.put(r));}}$('fontstatus').textContent='등록 글꼴 '+fontAliases.size+'개 이름';status('글꼴 저장 완료 · 정확한 줄바꿈을 위해 문서를 다시 열어주세요');if(doc&&doc.kind!=='pdf'){const old=p;build((await renderNode(doc,0)).ratio);busy=false;go(old);}}catch(e){status('글꼴 추가 실패: '+e)}finally{busy=false}};

(async()=>{offline();await initFonts();$('file').disabled=false;$('openfile').disabled=false;try{const mod=await import('./vendor/rhwp.js');await mod.default({module_or_path:new URL('./vendor/rhwp_bg.wasm',import.meta.url)});Doc=mod.HwpDocument;engineReady=true;$('file').disabled=false;$('openfile').disabled=false;status('렌더링 엔진 준비 완료');offline()}catch(e){status('엔진 초기화 실패: '+e+' / Windows 준비 스크립트 실행 후 배포 필요')}})();

const release='1104';let updateBusy=false;
function updateProbe(w){return new Promise(resolve=>{if(!w)return resolve(null);const ch=new MessageChannel();const timer=setTimeout(()=>{ch.port1.close();resolve(null)},1500);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};w.postMessage({type:'HWP_VERSION'},[ch.port2])})}
async function checkUpdate(manual=false){if(updateBusy||!navigator.onLine)return;updateBusy=true;const label=$('updatestatus');try{const r=await fetch('./version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();if(!/^\d+$/.test(v.version))throw Error('버전 정보 오류');if(v.version===release){label.textContent='최신 버전';return;}label.textContent='새 버전 '+v.label+' 저장 중';const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await reg.update();const until=Date.now()+600000;while(Date.now()<until){const d=await updateProbe(navigator.serviceWorker.controller);if(d?.ok&&d.version===v.version){label.textContent='업데이트 준비 완료';$('update').textContent='새 버전 적용';$('update').onclick=()=>{if((doc||busy)&&!confirm('열람 중인 문서를 닫고 업데이트하시겠습니까?'))return;location.reload()};if(manual&&!doc&&!busy)location.reload();return;}await wait(1500);}throw Error('새 버전 준비 시간 초과');}catch(e){label.textContent='업데이트 확인 실패 · 기존 버전 유지';log('update: '+e);}finally{updateBusy=false;}}
$('update').onclick=()=>checkUpdate(true);window.addEventListener('online',()=>checkUpdate());document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate()});setTimeout(()=>checkUpdate(),3000);
