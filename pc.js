/* PC Box Clash: each side adds screenshots of their own Pokémon Champions box. The game cuts the pictures into
   single Pokémon, draws 6 per side as pictures, and the two sides take turns cursing the other team's slots.
   Loaded the first time the mode is opened. Pictures stay in this browser (IndexedDB) and are never uploaded.
   Rules: every Pokémon in the pictures is in the draw. 1 random slot per side is Knock Off. Each side protects 1 slot,
   then they alternate 3 cards each (Roar, Roar, Present). A curse stays on its slot even if Roar replaces the Pokémon. */
(()=>{
const N=6, el=(t,c,x)=>{const n=document.createElement(t); if(c) n.className=c; if(x!=null) n.textContent=x; return n;};
const btn=(c,x,f)=>{const b=el("button",c,x); b.type="button"; b.addEventListener("click",f); return b;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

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
    t.getContext("2d").drawImage(im,b.x*k,b.y*k,b.w*k,b.h*k,0,0,z,z); const p=print(t);
    return p.ink<4?null:{src:t.toDataURL("image/webp",.86),f:p.f}; }).filter(Boolean)).filter(r=>r.length);
}
// Screenshots taken while scrolling can share rows. A row that is already in the box is skipped; the same Pokémon owned twice still counts twice.
function addRows(box,rows){
  let add=0, skip=0; const have=[]; box.forEach(t=>{(have[t.r]=have[t.r]||[]).push(t)}); let r=box.length?Math.max(...box.map(t=>t.r))+1:0;
  const old=have.filter(Boolean);
  rows.forEach(row=>{ if(old.some(o=>o.length===row.length&&row.length>1&&row.every((t,i)=>dist(t.f,o[i].f)<SAME))){skip+=row.length; return;}
    row.forEach(t=>{t.r=r; box.push(t); add++;}); r++; });
  return {add,skip};
}

/* ---------- Storage ---------- */
const idb=()=>new Promise((ok,no)=>{const q=indexedDB.open("choicePC",1); q.onupgradeneeded=()=>q.result.createObjectStore("box"); q.onsuccess=()=>ok(q.result); q.onerror=()=>no(q.error);});
async function saveBox(p){try{const d=await idb(), t=d.transaction("box","readwrite"); t.objectStore("box").put(BOX[p],p); await new Promise((ok,no)=>{t.oncomplete=ok; t.onerror=no;}); d.close();}catch(e){}}
async function loadBox(){try{const d=await idb(), s=d.transaction("box").objectStore("box"); await Promise.all(["A","B"].map(p=>new Promise(ok=>{const q=s.get(p); q.onsuccess=()=>{if(Array.isArray(q.result)) BOX[p]=q.result; ok();}; q.onerror=ok;}))); d.close();}catch(e){}}
const saveG=()=>{try{localStorage.setItem("choicePC",JSON.stringify({G:G&&G.ph!=="spin"?G:null,score:SCORE,first:FIRST}))}catch(e){}};

/* ---------- State ---------- */
const BOX={A:[],B:[]}; let G=null, SCORE={A:0,B:0}, FIRST="A", CARD=null, SWAP=false, BUSY="", NOTE="", FX=null;
const CARDS={
  roar:["📣","Roar",["ไล่ตัวนี้ออก สุ่มตัวใหม่จากกล่องของเขา","Drive it out; a new one comes from their box"]],
  present:["🎁","Present",["ยัดไอเทมที่สุ่มได้ ต้องถือลงสนาม","Force a random item on it"]]};
// Pokémon that can still come out for p: not on the team, not driven out this round, not a picture already on the team.
function reserve(p){const t=G.team[p], out=G.out[p]; return BOX[p].map((_,i)=>i).filter(i=>!t.includes(i)&&!out.includes(i)&&!t.some(j=>j!=null&&dist(BOX[p][j].f,BOX[p][i].f)<SAME));}
const one=a=>a[Math.floor(Math.random()*a.length)];
function kinds(p){const u=[]; for(const t of BOX[p]){ if(!u.some(f=>dist(f,t.f)<SAME)) u.push(t.f); if(u.length>8) break; } return u.length;}
const ready=p=>kinds(p)>=N;

async function draw(){
  if(!ready("A")||!ready("B")||(G&&G.ph==="spin")) return;
  const first=FIRST; FIRST=other(FIRST);
  G={ph:"spin",first,turn:first,team:{A:[],B:[]},out:{A:[],B:[]},guard:{A:null,B:null},ko:{},gift:{A:{},B:{}},hand:{},log:[]}; CARD=null; SWAP=false; FX=null;
  for(const p of P) for(let n=0;n<40&&G.team[p].length<N;n++){ G.team[p]=[]; for(let i=0;i<N;i++){const r=reserve(p); if(!r.length) break; G.team[p].push(one(r));} }
  if(P.some(p=>G.team[p].length<N)){G=null; view(); return;}
  for(const p of P){G.ko[p]=Math.floor(Math.random()*N); const r=Math.min(2,reserve(other(p)).length); G.hand[p]=["roar","roar","present"].map((c,i)=>i<2&&i>=r?"present":c);}
  if(typeof countDraw==="function") countDraw("pcbox");
  view(); sfx("roll");
  if(!still()){
    const im=P.flatMap(p=>[...root.querySelectorAll('[data-lane="'+p+'"] .pcs img')].map((x,i)=>({x,p,i}))), t0=Date.now();
    while(Date.now()-t0<2100&&root.isConnected&&!root.hidden){const stop=Math.max(0,Math.floor((Date.now()-t0-900)/200)); im.forEach(o=>{o.x.src=o.i<stop?BOX[o.p][G.team[o.p][o.i]].src:one(BOX[o.p]).src;}); await wait(70);}
  }
  G.ph="guard"; sfx("land"); saveG(); view();
}
function say(t){G.log.unshift(t);}
function tap(p,i){       // a slot of p was tapped
  if(!G||BUSY) return;
  if(SWAP){ const r=reserve(p); if(!r.length){NOTE=L("กล่องนี้ไม่มีตัวสำรองเหลือแล้ว","No Pokémon left in this box"); view(); return;}
    G.out[p].push(G.team[p][i]); G.team[p][i]=one(r); SWAP=false; NOTE=""; FX=[p,i,"swap"]; say(["swap",p,i]); sfx("land"); saveG(); view(); return; }
  if(G.ph==="guard"&&p===G.turn){ G.guard[p]=i; sfx("protect"); say(["guard",p,i]); FX=[p,i,"guard"];
    if(G.guard[other(p)]==null) G.turn=other(p); else {G.ph="curse"; G.turn=G.first;} saveG(); view(); return; }
  if(G.ph==="curse"&&CARD!=null&&p===other(G.turn)&&!blocked(p,i)){
    const me=G.turn, c=G.hand[me].splice(CARD,1)[0]; CARD=null; NOTE="";
    if(c==="roar"){ G.out[p].push(G.team[p][i]); G.team[p][i]=one(reserve(p)); say(["roar",me,i]); sfx("roar"); }
    else { const used=Object.values(G.gift[p]); let it,n=0; do{it=one(GENERAL)}while(used.includes(it)&&n++<40); G.gift[p][i]=it; say(["present",me,i,it]); sfx("present"); }
    FX=[p,i,c]; if(G.hand[p].length) G.turn=p; else if(!G.hand[me].length) G.ph="done"; saveG(); view();
    if(G.ph==="done") setTimeout(()=>{if(G&&G.ph==="done"&&!root.hidden) sfx("badge");},1300);
  }
}
// Why a card can't go on slot i of p, or "".
function blocked(p,i,c=CARD!=null?G.hand[G.turn][CARD]:null){
  if(G.guard[p]===i) return "guard";
  if(c==="roar"&&!reserve(p).length) return "empty";
  if(c==="present"&&G.ko[p]===i) return "ko";
  if(c==="present"&&G.gift[p][i]) return "gift";
  return "";
}

/* ---------- Screen ---------- */
const css=`
#pcVeil{display:block;overflow:auto;padding:0;background:var(--bezel) radial-gradient(var(--bezel2) 1.2px,transparent 1.6px) 0 0/14px 14px;color:var(--ink)}
#pcVeil[hidden]{display:none}
.pcw{max-width:940px;margin:0 auto;padding:10px 12px 190px;display:grid;gap:12px}
.pctop{display:flex;align-items:center;gap:10px;color:#fff}.pctop h2{margin:0;flex:1;font-family:var(--display);font-weight:600;font-size:21px;line-height:1.2}
.pctop h2 small{display:block;font-family:var(--body);font-weight:400;font-size:13px;color:#cfd6ea}
.pctop .btn{min-height:44px;color:var(--ink)}
.pcl{display:grid;gap:12px}@media(min-width:760px){.pcl{grid-template-columns:1fr 1fr}}
.pclane{background:var(--screen);border:4px solid var(--ink);border-radius:14px;padding:10px;min-width:0}
.pclane.act{box-shadow:0 0 0 4px var(--yellow)}
.pch{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-family:var(--display);font-weight:600;font-size:17px}
.pch img{width:36px;height:36px;border-radius:50%;border:3px solid var(--ink);background:#fff}.pch span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pch em{font-style:normal;font-size:14px;color:var(--muted)}
.pcs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.pcs button{position:relative;display:block;padding:0;border:3px solid var(--ink);border-radius:12px;background:#dcd8ec;box-shadow:0 3px 0 var(--ink);overflow:hidden;aspect-ratio:1/.9;color:var(--ink);font-family:var(--body);cursor:default}
.pcs img{width:100%;height:100%;object-fit:cover;display:block}
.pcs button.can{cursor:pointer;outline:3px dashed var(--red);outline-offset:1px}.pcs button.can.own{outline-color:var(--green)}
.pcs button:focus-visible,.pcbar button:focus-visible{outline:4px solid var(--yellow)}
.pcs button.no img{opacity:.4}.pcs button.lab img{transform:translateY(-9%) scale(.86)}
.pct{position:absolute;left:0;right:0;bottom:0;padding:2px 4px;font-size:12px;line-height:1.3;font-weight:700;text-align:center;overflow-wrap:anywhere;color:#fff;background:#1f2638}
.pct.g{background:#a02d68}.pcg{position:absolute;top:3px;right:3px;font-size:12px;font-weight:700;line-height:1;padding:4px 6px;border-radius:7px;background:#1d7a40;color:#fff}
.pcs button.guarded{box-shadow:0 0 0 3px var(--green),0 3px 0 3px var(--ink)}
.pcs button.fx{animation:pcfx .5s ease-out}@keyframes pcfx{0%{transform:scale(.6) rotate(-8deg)}60%{transform:scale(1.08)}100%{transform:none}}
@media(prefers-reduced-motion:reduce){.pcs button.fx{animation:none}}
.pcbar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:4px solid var(--ink);padding:10px 12px calc(10px + env(safe-area-inset-bottom))}
.pcbar>div{max-width:916px;margin:0 auto;display:grid;gap:8px}.pcbar p{margin:0;font-size:16px;font-weight:600;line-height:1.4}.pcbar p.n{font-size:14px;font-weight:400;color:var(--muted)}
.pccards{display:flex;gap:8px}.pccards button{flex:1 1 0;min-width:0;min-height:62px;cursor:pointer;text-align:left;padding:6px 9px;border:3px solid var(--ink);border-radius:10px;background:#fff;box-shadow:0 3px 0 var(--ink);font-family:var(--body);font-size:12px;line-height:1.3;color:var(--ink)}
.pccards b{display:block;font-family:var(--display);font-size:15px}.pccards .on{background:var(--yellow);transform:translateY(-3px)}
.pcrow{display:flex;flex-wrap:wrap;gap:8px}.pcrow .btn{flex:1 1 120px;min-height:46px}.pcrow .go{background:var(--yellow)}.pcrow .btn:disabled{opacity:.5;cursor:not-allowed}
.pcadd{display:block;text-align:center;cursor:pointer;min-height:46px}.pcadd input{position:absolute;opacity:0;width:1px;height:1px}.pcadd:focus-within{outline:4px solid var(--yellow)}
.pcth{display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:4px;max-height:190px;overflow:auto;margin:10px 0}.pcth img{width:100%;border-radius:6px;display:block}
.pcnote{font-size:14px;line-height:1.5;margin:8px 0 0;color:var(--muted)}.pcnote.bad{color:#a3141f;font-weight:600}
.pchelp{background:var(--screen);border:4px solid var(--ink);border-radius:14px;padding:12px;font-size:15px;line-height:1.55}.pchelp ol{margin:0;padding-left:22px}
.pclog{color:#dfe5f5;font-size:14px;line-height:1.55;margin:0;padding:0 4px;list-style:none}`;
const root=el("div","veil"); root.id="pcVeil"; root.hidden=true; root.setAttribute("role","dialog"); root.setAttribute("aria-modal","true"); root.setAttribute("aria-label","PC Box Clash");
document.head.append(el("style","",css)); document.body.append(root);
const face=p=>{const i=new Image(); i.alt=""; i.src=avFile(H.av&&H.av[p]!=null?H.av[p]:p==="A"?0:1); return i;};
const nm=p=>$("name"+p).value.trim()||L("ผู้เล่น ","Player ")+p;
function logText(e){const [k,p,i,it]=e, s=L("ช่อง ","slot ")+(i+1);
  return k==="guard"?"🛡 "+nm(p)+L(" Protect "," protects ")+s : k==="roar"?"📣 "+nm(p)+L(" ใช้ Roar ใส่"," used Roar on ")+s
    : k==="present"?"🎁 "+nm(p)+L(" ใช้ Present ใส่"," used Present on ")+s+": "+it : "🔁 "+L("เปลี่ยนตัวของ ","Swapped ")+nm(p)+" "+s;}
function head(){
  const t=el("div","pctop"), h=el("h2","","PC Box Clash"); h.append(el("small","",L("กล่องใครกล่องมัน แต่คำสาปของเพื่อน","Your box. Your friend's curses.")));
  t.append(h); if(G&&G.ph!=="spin") t.append(btn("btn",L("กล่อง","Boxes"),()=>{if(G.ph!=="done"&&!confirmLeave()) return; G=null; NOTE=""; saveG(); sfx("back"); view();}));
  t.append(btn("btn",L("ปิด","Close"),()=>{sfx("close"); show(false);})); return t;
}
let LEAVE=0; function confirmLeave(){ if(Date.now()-LEAVE<4000) return true; LEAVE=Date.now(); NOTE=L("กด “กล่อง” อีกครั้งเพื่อทิ้งรอบนี้","Tap “Boxes” again to drop this round"); view(); return false; }
function laneHead(p,extra){const h=el("div","pch"); h.append(face(p),el("span","",nm(p)),el("em","",extra)); return h;}
function setup(w){
  const hp=el("div","pchelp"), ol=el("ol");
  [L("เปิดหน้ากล่องใน Pokémon Champions แล้วแคปหน้าจอ เลื่อนลงแล้วแคปต่อจนครบ","Open your box in Pokémon Champions and take a screenshot. Scroll down and repeat until you have them all."),
   L("แต่ละฝ่ายใส่ภาพของตัวเอง เลือกหลายภาพพร้อมกันได้","Each side adds their own pictures. You can pick several at once."),
   L("กดสุ่ม ได้ฝ่ายละ 6 ตัว แล้วสาปกันเลย","Press draw: 6 Pokémon each, then start cursing.")].forEach(x=>ol.append(el("li","",x)));
  hp.append(ol,el("p","pcnote",L("ภาพเก็บไว้ในเครื่องนี้เท่านั้น ไม่ถูกส่งไปไหน","Pictures stay on this device and are never uploaded."))); w.append(hp);
  const l=el("div","pcl"); w.append(l);
  P.forEach(p=>{ const d=el("section","pclane"); d.dataset.lane=p; d.append(laneHead(p,BOX[p].length+L(" ตัว"," Pokémon")));
    if(BOX[p].length){const t=el("div","pcth"); BOX[p].forEach(x=>{const i=new Image(); i.alt=""; i.src=x.src; t.append(i);}); d.append(t);}
    const lab=el("label","btn pcadd",BUSY===p?L("กำลังแยกรูป…","Reading…"):BOX[p].length?L("📷 เพิ่มภาพ","📷 Add more"):L("📷 ใส่ภาพกล่อง","📷 Add box screenshots")), inp=el("input"); inp.type="file"; inp.accept="image/*"; inp.multiple=true; inp.disabled=!!BUSY; inp.id="pcFile"+p;
    inp.addEventListener("change",()=>add(p,[...inp.files])); lab.append(inp); d.append(lab);
    const r=el("div","pcrow"); r.style.marginTop="8px"; const o=other(p);
    if(!BOX[p].length&&BOX[o].length) r.append(btn("btn",L("ใช้กล่องเดียวกับ ","Same box as ")+nm(o),()=>{BOX[p]=BOX[o].slice(); saveBox(p); sfx("select"); view();}));
    if(BOX[p].length) r.append(btn("btn",L("ล้างกล่องนี้","Clear this box"),()=>{BOX[p]=[]; MSG[p]=null; saveBox(p); sfx("back"); view();}));
    if(r.children.length) d.append(r);
    if(MSG[p]) d.append(el("p","pcnote"+(MSG[p][1]?" bad":""),MSG[p][0]));
    if(BOX[p].length&&!ready(p)) d.append(el("p","pcnote bad",L("ต้องมีอย่างน้อย 6 ตัวที่ไม่ซ้ำกัน","Needs at least 6 different Pokémon")));
    l.append(d); });
  const b=el("div","pcbar"), i=el("div"), r=el("div","pcrow"), go=btn("btn go",L("🎲 สุ่มทีม","🎲 Draw teams"),draw); go.id="pcDraw"; go.disabled=!ready("A")||!ready("B")||!!BUSY; r.append(go);
  i.append(el("p","n",go.disabled?L("ใส่ภาพกล่องให้ครบทั้งสองฝ่ายก่อน","Add both boxes first"):L("พร้อมแล้ว ทุกตัวในกล่องมีสิทธิ์ออก","Ready. Every Pokémon in the boxes can come out.")),r); b.append(i); w.append(b);
}
const MSG={A:null,B:null};
async function add(p,files){
  if(!files.length||BUSY) return; BUSY=p; MSG[p]=null; view(); await wait(30); let add=0,skip=0,bad=0;
  for(const f of files){ try{const rows=await cut(f); if(!rows.length) bad++; else {const r=addRows(BOX[p],rows); add+=r.add; skip+=r.skip;}}catch(e){bad++;} await wait(0); }
  BUSY=""; const t=[]; if(add) t.push(L("เพิ่ม "+add+" ตัว","Added "+add)); if(skip) t.push(L("ข้าม "+skip+" ตัวที่อยู่ในแถวซ้ำ","skipped "+skip+" in repeated rows"));
  if(bad) t.push(L(bad+" ภาพหากล่องไม่เจอ ใช้ภาพแคปเต็มจอที่ไม่ครอปหรือย่อ",bad+" picture(s) had no box. Use full, uncropped screenshots."));
  MSG[p]=[t.join(" · "),bad>0]; await saveBox(p); sfx(add?"catch":"back"); view();
}
function play(w){
  const l=el("div","pcl"); w.append(l); const cur=G.ph==="curse"&&CARD!=null;
  P.forEach(p=>{ const act=(G.ph==="guard"||G.ph==="curse")&&G.turn===p, d=el("section","pclane"+(act?" act":"")); d.dataset.lane=p; d.append(laneHead(p,L("ชนะ ","Wins ")+SCORE[p]));
    const s=el("div","pcs"); G.team[p].forEach((x,i)=>{
      const own=G.ph==="guard"&&G.turn===p, aim=cur&&G.turn!==p, bl=aim?blocked(p,i):"", can=G.ph!=="spin"&&(SWAP||own||(aim&&!bl));
      const b=btn((can?"can":"")+(own?" own":"")+(aim&&bl?" no":"")+(G.guard[p]===i?" guarded":"")+(G.ph!=="spin"&&(G.ko[p]===i||G.gift[p][i])?" lab":"")+(FX&&FX[0]===p&&FX[1]===i?" fx":""),null,()=>tap(p,i)); b.disabled=!can;
      const im=new Image(); im.alt=""; im.src=BOX[p][x].src; b.append(im); const on=G.ph!=="spin";
      if(on&&G.guard[p]===i) b.append(el("span","pcg","🛡"));
      if(on&&G.ko[p]===i) b.append(el("span","pct",L("ห้ามถือไอเทม","No item"))); else if(G.gift[p][i]) b.append(el("span","pct g","🎁 "+G.gift[p][i]));
      b.setAttribute("aria-label",nm(p)+" "+L("ช่อง ","slot ")+(i+1)+(G.ko[p]===i?" Knock Off":"")+(G.gift[p][i]?" "+G.gift[p][i]:"")+(G.guard[p]===i?" Protect":"")); s.append(b); });
    d.append(s); l.append(d); });
  if(G.log.length){const u=el("ul","pclog"); G.log.slice(0,8).forEach(e=>u.append(el("li","",logText(e)))); w.append(u);}
  const b=el("div","pcbar"), i=el("div"); b.append(i); w.append(b); const me=nm(G.turn), op=nm(other(G.turn)), msg=el("p"); msg.setAttribute("aria-live","polite"); i.append(msg);
  if(G.ph==="spin"){msg.textContent=L("กำลังสุ่ม…","Drawing…"); return;}
  if(SWAP){ msg.textContent=L("แตะตัวที่ซ้ำหรือใช้ลงแข่งไม่ได้ เพื่อสุ่มตัวใหม่","Tap a Pokémon you can't use to redraw it"); const r=el("div","pcrow"); r.append(btn("btn",L("ยกเลิก","Cancel"),()=>{SWAP=false; view();})); i.append(r); return; }
  const sw=()=>btn("btn",L("🔁 ตัวซ้ำ / ใช้ไม่ได้","🔁 Can't use one"),()=>{SWAP=true; CARD=null; NOTE=""; view();});
  if(G.ph==="guard"){ msg.textContent="🛡 "+me+L(": เลือก Protect ช่องของตัวเอง 1 ช่อง",": protect 1 of your own slots"); i.append(el("p","n",NOTE||L("ช่องนี้จะโดนการ์ดของอีกฝ่ายไม่ได้","Your rival's cards can't touch it"))); const r=el("div","pcrow"); r.append(sw()); i.append(r); }
  else if(G.ph==="curse"){
    msg.textContent=CARD==null?me+L(": เลือกการ์ดสาป ",": pick a curse for ")+op:L("แตะช่องของ "+op+" ที่จะสาป","Tap the slot of "+op+" to curse"); if(NOTE) i.append(el("p","n",NOTE));
    const c=el("div","pccards"); G.hand[G.turn].forEach((k,j)=>{const x=CARDS[k], q=btn(CARD===j?"on":"",null,()=>{CARD=CARD===j?null:j; NOTE=""; sfx("select"); view();}); q.append(el("b","",x[0]+" "+x[1]),el("span","",L(x[2][0],x[2][1]))); q.setAttribute("aria-pressed",CARD===j?"true":"false"); c.append(q);}); i.append(c);
    const r=el("div","pcrow");
    if(CARD!=null&&!G.team[other(G.turn)].some((_,j)=>!blocked(other(G.turn),j))) r.append(btn("btn go",L("ใช้ใบนี้ไม่ได้ · ข้าม","No target · skip"),()=>{const m=G.turn; G.hand[m].splice(CARD,1); CARD=null; if(G.hand[other(m)].length) G.turn=other(m); else if(!G.hand[m].length) G.ph="done"; saveG(); view();}));
    if(r.children.length) i.append(r); }
  else { msg.textContent=G.won?"🏆 "+nm(G.won)+L(" ชนะ!"," wins!"):L("จัดทีมตามนี้ แล้วไปแข่งในเกมได้เลย","Build these teams and go battle!"); if(!G.won) i.append(el("p","n",L("แข่งจบแล้วกลับมากดว่าใครชนะ","Come back and tap the winner")));
    const r=el("div","pcrow"); if(!G.won){ P.forEach(p=>{r.append(btn("btn",nm(p)+L(" ชนะ"," won"),()=>{G.won=p; SCORE[p]++; saveG(); sfx("win"); view();}));}); r.append(sw()); }
    r.append(btn("btn go",L("🎲 สุ่มใหม่","🎲 Draw again"),draw)); i.append(r); }
}
function view(){ const y=root.scrollTop, w=el("div","pcw"); w.append(head()); G?play(w):setup(w); root.replaceChildren(w); root.scrollTop=y; FX=null;
  const b=w.querySelector(".pcbar"); if(b){ w.style.paddingBottom=b.offsetHeight+18+"px"; root.style.scrollPaddingBottom=b.offsetHeight+14+"px"; }
  // On a phone, bring the team being acted on above the bar.
  const f=G&&(G.ph==="guard"?G.turn:G.ph==="curse"?(CARD!=null?other(G.turn):null):null), t=f&&w.querySelector('[data-lane="'+f+'"]'); if(t) t.scrollIntoView({block:"nearest",behavior:still()?"auto":"smooth"}); }
function show(on){ modal("pcVeil",on); PCBOX.open=on; document.body.style.overflow=on?"hidden":""; if(on) view(); }
root.addEventListener("keydown",e=>{ if(e.key==="Escape"){e.stopPropagation(); show(false);} });
let boot=null;
const PCBOX=window.PCBOX={open:false,get phase(){return G?G.ph:"setup"},cut,start(){ return boot=boot||loadBox().then(()=>{ try{const j=JSON.parse(localStorage.getItem("choicePC")||"null"); if(j){SCORE=j.score||SCORE; FIRST=j.first||FIRST; if(j.G&&P.every(p=>j.G.team[p].every(i=>BOX[p][i]))) G=j.G;}}catch(e){} }),
  boot.then(()=>{if(ready("A")&&ready("B")){}else if(G) G=null; show(true);}); },
  _t:{BOX,get G(){return G},reserve,tap,draw,kinds}};
})();
