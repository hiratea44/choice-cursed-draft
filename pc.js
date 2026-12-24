/* PC Box Clash, box side: turns screenshots of a Pokémon Champions box into single Pokémon, keeps both boxes in this browser
   (IndexedDB, never uploaded), and hands the main game random Pokémon as picture "types" (see PCT in index.html).
   The round itself (Future Sight, secret commands, reveal scenes, series, share card) runs in the main engine. */
(()=>{
const el=(t,c,x)=>{const n=document.createElement(t); if(c) n.className=c; if(x!=null) n.textContent=x; return n;};
const btn=(c,x,f)=>{const b=el("button",c,x); b.type="button"; b.addEventListener("click",f); return b;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const BOX={A:[],B:[]}; let BUSY=""; const MSG={A:null,B:null};
const newId=()=>{let n=1; try{n=(+localStorage.getItem("choicePCn")||0)+1; localStorage.setItem("choicePCn",n)}catch(e){n=Date.now()%1e9} return n;};

/* ---------- Pictures → tiles ---------- */
// Box tiles are pale squares, or purple squares with a pale frame when selected. Each one is a connected pale shape.
function shapes(px,w,h){
  const m=new Uint8Array(w*h), st=new Int32Array(w*h), out=[];
  for(let i=0;i<w*h;i++){const r=px[i*4],g=px[i*4+1],b=px[i*4+2]; if(r>196&&g>192&&b>214&&b-r<44&&r-g<26&&g-r<20) m[i]=1;}
  for(let s=0;s<w*h;s++){ if(m[s]!==1) continue; let n=0,x0=w,x1=0,y0=h,y1=0; st[n++]=s; m[s]=2;
    while(n){const i=st[--n],x=i%w,y=(i/w)|0; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
      if(x>0&&m[i-1]===1){m[i-1]=2;st[n++]=i-1} if(x<w-1&&m[i+1]===1){m[i+1]=2;st[n++]=i+1}
      if(y>0&&m[i-w]===1){m[i-w]=2;st[n++]=i-w} if(y<h-1&&m[i+w]===1){m[i+w]=2;st[n++]=i+w}}
    out.push({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1}); }
  return out;
}
// Keep the squares of the most common size, then sort them into rows. Rows cut off by the edge of the list are not square, so they drop out.
function rowsOf(list,w){
  const sq=list.filter(b=>b.w>w*.025&&b.w<w*.2&&b.w/b.h>.86&&b.w/b.h<1.16); if(!sq.length) return [];
  const near=(a,b)=>Math.abs(a.w-b.w)<=Math.max(2,b.w*.08);
  const ref=sq.map(b=>[sq.filter(a=>near(a,b)).length,b]).sort((a,b)=>b[0]-a[0])[0][1], rows=[];
  sq.filter(a=>near(a,ref)).sort((a,b)=>a.y-b.y).forEach(b=>{const r=rows.find(q=>Math.abs(q[0].y-b.y)<ref.h*.4); r?r.push(b):rows.push([b]);});
  // The box list is 8 tiles wide with narrow gaps, which tells it apart from other pictures.
  const tight=r=>r.some((b,i)=>i>=3&&b.x-r[i-3].x<ref.w*3.9);
  rows.forEach(r=>r.sort((a,b)=>a.x-b.x)); return rows.some(tight)?rows:[];
}
// A small colour print of the Pokémon, with the tile background and the two badge corners left out.
function print(cv){
  const k=12, c=document.createElement("canvas"); c.width=c.height=k*4; const g=c.getContext("2d",{willReadFrequently:true}); g.drawImage(cv,0,0,k*4,k*4);
  const d=g.getImageData(0,0,k*4,k*4).data, f=[]; let ink=0;
  for(let y=1;y<k-1;y++) for(let x=1;x<k-1;x++){
    if((x<4&&y<4)||(x>8&&y>8)) continue; let r=0,gg=0,b=0,n=0;
    for(let j=0;j<4;j++) for(let i=0;i<4;i++){const q=((y*4+j)*k*4+x*4+i)*4,R=d[q],G=d[q+1],B=d[q+2];
      const bg=(R>190&&G>184&&B>205&&B-R<60)||(B>195&&B-R>60&&B-R<150&&Math.abs(R-G)<45&&R>95); if(!bg){r+=R;gg+=G;b+=B;n++;} }
    if(n>1) ink++; const a=n/16; f.push(Math.round(r/16+200*(1-a)),Math.round(gg/16+200*(1-a)),Math.round(b/16+200*(1-a))); }
  return {f,ink};
}
const dist=(a,b)=>{let s=0; for(let i=0;i<a.length;i++) s+=Math.abs(a[i]-b[i]); return s/a.length;};
const SAME=6.2;   // prints closer than this show the same Pokémon (real boxes: copies 0.8–2.8, recolours of one species about 5.5, different species from 7)
async function cut(file){
  const im=await new Promise((ok,no)=>{const u=URL.createObjectURL(file), i=new Image(); i.onload=()=>{URL.revokeObjectURL(u); ok(i)}; i.onerror=()=>{URL.revokeObjectURL(u); no(new Error("image"))}; i.src=u;});
  const W=im.naturalWidth, H0=im.naturalHeight, w=Math.min(1200,W), k=W/w, h=Math.round(H0/k), c=document.createElement("canvas"); c.width=w; c.height=h;
  const g=c.getContext("2d",{willReadFrequently:true}); g.drawImage(im,0,0,w,h);
  const rows=rowsOf(shapes(g.getImageData(0,0,w,h).data,w,h),w);
  return rows.map(r=>r.map(b=>{ const t=document.createElement("canvas"), z=Math.min(144,Math.round(b.w*k)); t.width=t.height=z;
    const e=b.w*k*.035; t.getContext("2d").drawImage(im,b.x*k+e,b.y*k+e,b.w*k-2*e,b.h*k-2*e,0,0,z,z); const p=print(t);
    return p.ink<4?null:{src:t.toDataURL("image/webp",.86),f:p.f}; }).filter(Boolean)).filter(r=>r.length);
}
// Screenshots taken while scrolling can share rows. A row that is already in the box is skipped; the same Pokémon owned twice still counts twice.
function addRows(box,rows){
  let add=0, skip=0; const have=[]; box.forEach(t=>{(have[t.r]=have[t.r]||[]).push(t)}); let r=box.length?Math.max(...box.map(t=>t.r))+1:0;
  const old=have.filter(Boolean);
  rows.forEach(row=>{ if(old.some(o=>o.length===row.length&&row.length>1&&row.every((t,i)=>dist(t.f,o[i].f)<SAME))){skip+=row.length; return;}
    row.forEach(t=>{t.r=r; t.id=newId(); box.push(t); add++;}); r++; });
  return {add,skip};
}

/* ---------- Storage ---------- */
const idb=()=>new Promise((ok,no)=>{const q=indexedDB.open("choicePC",1); q.onupgradeneeded=()=>q.result.createObjectStore("box"); q.onsuccess=()=>ok(q.result); q.onerror=()=>no(q.error);});
async function saveBox(p){try{const d=await idb(), t=d.transaction("box","readwrite"); t.objectStore("box").put(BOX[p],p); await new Promise((ok,no)=>{t.oncomplete=ok; t.onerror=no;}); d.close();}catch(e){}}
async function loadBox(){try{const d=await idb(), s=d.transaction("box").objectStore("box"); await Promise.all(["A","B"].map(p=>new Promise(ok=>{const q=s.get(p); q.onsuccess=()=>{if(Array.isArray(q.result)) BOX[p]=q.result; ok();}; q.onerror=ok;}))); d.close();}catch(e){}}

/* ---------- What the main game asks for ---------- */
const by={};   // id -> tile
function register(){ for(const p of P) BOX[p].forEach((t,i)=>{ by[t.id]=t; if(!t.url){const [h,d]=t.src.split(","), b=atob(d), u=new Uint8Array(b.length); for(let k=0;k<b.length;k++) u[k]=b.charCodeAt(k); Object.defineProperty(t,"url",{value:URL.createObjectURL(new Blob([u],{type:h.slice(5,-7)})),enumerable:false});}
  PCT["-"+t.id]=["#"+(i+1),"#"+(i+1),"#e1dcec url("+t.url+") center/contain no-repeat",0,t.src]; }); }
const rnd=n=>Math.floor((RNG?RNG():Math.random())*n), one=a=>a[rnd(a.length)];
const like=(a,b)=>a&&b&&dist(a.f,b.f)<SAME;
function kindsIn(list){const u=[]; for(const t of list) if(!u.some(x=>like(x,t))) u.push(t); return u.length;}
const ready=p=>{const b=BOX[p]; if(ready[p+"n"]!==b.length||ready[p+"b"]!==b){ready[p+"n"]=b.length; ready[p+"b"]=b; ready[p]=kindsIn(b)>=6;} return ready[p];};
// Pokémon that may still join `team` (ids ≤ 0): no picture twice on one team.
const free=(p,team,no)=>BOX[p].filter(t=>!no.some(n=>n===t.id)&&!team.some(id=>-id===t.id||like(by[-id],t)));
function team(p,ban){
  const bt=ban!=null?by[-ban]:null, ok=BOX[p].filter(t=>!bt||(t!==bt&&!like(t,bt)));
  // Hard rules, "burnt box": the teams of the last 3 rounds sit out, as long as enough others are left.
  H.pcHot=H.pcHot||{A:[],B:[]}; if(REROLL||RETAKE) H.pcHot[p].shift();
  const hot=HARD()?H.pcHot[p].flat():[], cool=ok.filter(t=>!hot.includes(t.id)); let src=kindsIn(cool)>=8?cool:kindsIn(ok)>=6?ok:BOX[p], a=[];
  for(let n=0;n<60&&a.length<6;n++){ a=[]; for(let i=0;i<6;i++){const f=src.filter(t=>!a.some(id=>-id===t.id||like(by[-id],t))); if(!f.length) break; a.push(-one(f).id);} }
  H.pcHot[p]=[a.map(x=>-x)].concat(H.pcHot[p]).slice(0,3); store(); return a;
}
// A replacement for `was` on p's team. Whoever left this round stays out while others are available.
function draw(p,was){
  S.pcOut=S.pcOut||{A:[],B:[]}; if(was!=null&&was<0) S.pcOut[p].push(-was);
  let f=free(p,S.team[p],S.pcOut[p]); if(!f.length) f=free(p,S.team[p],[-was]); return f.length?-one(f).id:was;
}

/* ---------- Screens ---------- */
const css=`
#pcVeil,#pcSwap{display:block;overflow:auto;padding:0;background:var(--bezel) radial-gradient(var(--bezel2) 1.2px,transparent 1.6px) 0 0/14px 14px;color:var(--ink)}#pcVeil[hidden],#pcSwap[hidden]{display:none}
.pcw{max-width:940px;margin:0 auto;padding:12px 12px 120px;display:grid;gap:12px}
.pctop{display:flex;align-items:center;gap:10px;color:#fff}.pctop h2{margin:0;flex:1;font-family:var(--display);font-weight:600;font-size:21px;line-height:1.2}
.pctop h2 small{display:block;font-family:var(--body);font-weight:400;font-size:13px;color:#cfd6ea}.pctop .btn{min-height:44px}
.pcl{display:grid;gap:12px}@media(min-width:760px){.pcl{grid-template-columns:1fr 1fr}}
.pclane,.pchelp{background:var(--screen);border:4px solid var(--ink);border-radius:14px;padding:12px;min-width:0}.pchelp{font-size:15px;line-height:1.55}.pchelp ol{margin:0;padding-left:22px}
.pch{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-family:var(--display);font-weight:600;font-size:17px}.pch img{width:36px;height:36px;border-radius:50%;border:3px solid var(--ink);background:#fff}
.pch span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pch em{font-style:normal;font-size:14px;color:var(--muted)}
.pcrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.pcrow .btn{flex:1 1 120px;min-height:46px}
.pcadd{display:block;text-align:center;cursor:pointer;min-height:46px}.pcadd input{position:absolute;opacity:0;width:1px;height:1px}.pcadd:focus-within{outline:4px solid var(--yellow)}
.pcth{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:4px;max-height:190px;overflow:auto;margin:10px 0}.pcth img{width:100%;border-radius:6px;display:block}
.pcnote{font-size:14px;line-height:1.5;margin:8px 0 0;color:var(--muted)}.pcnote.bad{color:#a3141f;font-weight:600}
.pcbar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:4px solid var(--ink);padding:10px 12px calc(10px + env(safe-area-inset-bottom))}
.pcbar .btn{display:block;width:100%;max-width:916px;margin:0 auto;min-height:50px;background:var(--yellow);font-size:17px}.pcbar .btn:disabled{opacity:.5;cursor:not-allowed}`;
document.head.append(el("style","",css));
const mk=(id,label)=>{const d=el("div","veil"); d.id=id; d.hidden=true; d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label",label); document.body.append(d);
  d.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation(); close(d);}}); return d;};
const root=mk("pcVeil","PC Box Clash"), swapV=mk("pcSwap","Replace");
function close(d){ modal(d.id,false); document.body.style.overflow=""; sfx("close"); drawHist(); render(); }
function show(d){ modal(d.id,true); document.body.style.overflow="hidden"; d.scrollTop=0; }
const face=p=>{const i=new Image(); i.alt=""; i.src=avFile(avOf(p)); return i;};
function laneHead(p,extra){const h=el("div","pch"); h.append(face(p),el("span","",pname(p)),el("em","",extra)); return h;}
function top(d,title,sub){const t=el("div","pctop"), h=el("h2","",title); h.append(el("small","",sub)); t.append(h,btn("btn",L("ปิด","Close"),()=>close(d))); return t;}
function bar(x,f,dis){const b=el("div","pcbar"), g=btn("btn",x,f); g.id="pcGo"; g.disabled=!!dis; b.append(g); return b;}
function view(){
  const w=el("div","pcw"), y=root.scrollTop; w.append(top(root,"PC Box Clash",L("กล่องใครกล่องมัน แต่คำสาปของเพื่อน","Your box. Your friend's curses.")));
  const hp=el("div","pchelp"), ol=el("ol");
  [L("เปิดหน้ากล่องใน Pokémon Champions แล้วแคปหน้าจอ เลื่อนลงแล้วแคปต่อจนครบ","Open your box in Pokémon Champions and take a screenshot. Scroll down and repeat until you have them all."),
   L("แต่ละฝ่ายใส่ภาพของตัวเอง เลือกหลายภาพพร้อมกันได้","Each side adds their own pictures. You can pick several at once.")].forEach(x=>ol.append(el("li","",x)));
  hp.append(ol,el("p","pcnote",L("ภาพเก็บไว้ในเครื่องนี้เท่านั้น ไม่ถูกส่งไปไหน","Pictures stay on this device and are never uploaded."))); w.append(hp);
  const l=el("div","pcl"); w.append(l); const lock=S.phase!=="idle"&&S.phase!=="done";
  P.forEach(p=>{ const o=other(p), d=el("section","pclane"); d.append(laneHead(p,BOX[p].length+L(" ตัว"," Pokémon")));
    if(BOX[p].length){const t=el("div","pcth"); BOX[p].forEach(x=>{const i=new Image(); i.alt=""; i.src=x.url; t.append(i);}); d.append(t);}
    const lab=el("label","btn pcadd",BUSY===p?L("กำลังแยกรูป…","Reading…"):BOX[p].length?L("📷 เพิ่มภาพ","📷 Add more"):L("📷 ใส่ภาพกล่อง","📷 Add box screenshots")), inp=el("input"); inp.type="file"; inp.accept="image/*"; inp.multiple=true; inp.disabled=!!BUSY||lock; inp.id="pcFile"+p;
    inp.addEventListener("change",()=>add(p,[...inp.files])); lab.append(inp); d.append(lab);
    const r=el("div","pcrow");
    if(!BOX[p].length&&BOX[o].length) r.append(btn("btn",L("ใช้กล่องเดียวกับ ","Same box as ")+pname(o),()=>{BOX[p]=BOX[o].slice(); saveBox(p); register(); sfx("select"); view();}));
    if(BOX[p].length&&!lock) r.append(btn("btn",L("ล้างกล่องนี้","Clear this box"),()=>{BOX[p]=[]; MSG[p]=null; saveBox(p); sfx("back"); view();}));
    if(r.children.length) d.append(r);
    if(MSG[p]) d.append(el("p","pcnote"+(MSG[p][1]?" bad":""),MSG[p][0]));
    if(BOX[p].length&&!ready(p)) d.append(el("p","pcnote bad",L("ต้องมีอย่างน้อย 6 ตัวที่ไม่ซ้ำกัน","Needs at least 6 different Pokémon")));
    l.append(d); });
  const ok=ready("A")&&ready("B"); w.append(bar(ok?L("กล่องพร้อมแล้ว ✓","Boxes ready ✓"):L("ใส่ภาพกล่องให้ครบทั้งสองฝ่ายก่อน","Add both boxes first"),()=>{close(root); if(S.phase==="idle") openFS();},!ok||!!BUSY));
  root.replaceChildren(w); root.scrollTop=y;
}
async function add(p,files){
  if(!files.length||BUSY) return; BUSY=p; MSG[p]=null; view(); await wait(30); let add=0,skip=0,bad=0; BOX[p]=BOX[p].slice();
  for(const f of files){ try{const rows=await cut(f); if(!rows.length) bad++; else {const r=addRows(BOX[p],rows); add+=r.add; skip+=r.skip;}}catch(e){bad++;} await wait(0); }
  BUSY=""; const t=[]; if(add) t.push(L("เพิ่ม "+add+" ตัว","Added "+add)); if(skip) t.push(L("ข้าม "+skip+" ตัวที่อยู่ในแถวซ้ำ","skipped "+skip+" in repeated rows"));
  if(bad) t.push(L(bad+" ภาพหากล่องไม่เจอ ใช้ภาพแคปเต็มจอที่ไม่ครอปหรือย่อ",bad+" picture(s) had no box. Use full, uncropped screenshots."));
  MSG[p]=[t.join(" · "),bad>0]; register(); await saveBox(p); sfx(add?"catch":"back"); view();
}
// After the curses: replace a Pokémon that can't be used (a second form of one species, or not allowed). Its slot keeps its curses.
function swap(){
  const w=el("div","pcw"); w.append(top(swapV,L("เปลี่ยนตัวที่ใช้ไม่ได้","Replace one you can't use"),L("แตะตัวที่ซ้ำชนิดหรือลงแข่งไม่ได้ คำสาปในช่องยังอยู่","Tap a repeat or an illegal one. The slot keeps its curses.")));
  const l=el("div","pcl"); w.append(l);
  P.forEach(p=>{const d=el("section","pclane"), g=el("div","sgrid"); d.append(laneHead(p,""),g);
    S.team[p].forEach((t,i)=>g.append(slotBtn(p,i,false,false,()=>{ saveUndo(); const n=draw(p,t); if(n===t){toast(L("กล่องนี้ไม่มีตัวสำรองเหลือแล้ว","No Pokémon left in this box")); return;}
      S.team[p][i]=n; addLog(p,L("🔁 เปลี่ยนตัวช่อง "+(i+1)+": "+tn(t)+" → "+tn(n),"🔁 Replaced slot "+(i+1)+": "+tn(t)+" → "+tn(n))); render(); bump(els[p][i]); sfx("land"); swap(); }))); l.append(d);});
  const y=swapV.scrollTop; w.append(bar(L("เสร็จแล้ว ✓","Done ✓"),()=>close(swapV))); swapV.replaceChildren(w); if(swapV.hidden) show(swapV); else swapV.scrollTop=y;
}
// The shared screens say "type"; while this mode is on, reword what they write.
const fix=n=>{ if(n.nodeType===3){const a=n.nodeValue, b=pcText(a); if(a!==b) n.nodeValue=b;} else if(n.nodeType===1) n.childNodes.forEach(fix); };
const mo=new MutationObserver(ms=>{ if(PCB()) ms.forEach(m=>{ if(m.type==="characterData") fix(m.target); else m.addedNodes.forEach(fix); }); });
["rvVeil","cmdVeil","steps","cmpBar","lanes","verdict","slotTip","hlBox","tradeVeil","fsVeil"].forEach(id=>{const e=$(id); if(e){ mo.observe(e,{childList:true,subtree:true,characterData:true}); if(PCB()) fix(e);}});
window.PCBOX={ready,team,draw,swap,any:p=>-one(BOX[p]).id,ids:p=>BOX[p].map(t=>-t.id),open(){view(); show(root);},BOX,
  boot:loadBox().then(()=>{ for(const p of P) BOX[p].forEach(t=>{if(!t.id) t.id=newId();}); register(); })};
})();
