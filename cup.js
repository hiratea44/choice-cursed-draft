/* CHOICE Cup: the tournament pages and their video clips. Loaded on demand by index.html (cupLoad), it shares that page's
   globals (S, H, NET, L, tn, avatarSVG…). Events live in /api/cup; drafts are played in the normal Link Battle engine. */
const CUP=(()=>{
"use strict";
const API="/api/cup", KEY="choiceCup", MKEY="choiceCupM", STASH="choiceCupStash", TEAMTIME=600000;
let me={}, c=null, v="", d=null, off=0, timer=0, err="", busy=false, sel=null, last=0, sig="", tool=false, rules=false, auto="", dirty=false;
const F={name:"",av:null,clip:"yes",gid:""};   // what is being typed, kept across redraws
try{me=JSON.parse(localStorage.getItem(KEY)||"{}")||{}}catch(e){me={}}
const saveMe=()=>{try{localStorage.setItem(KEY,JSON.stringify(me))}catch(e){}};
const mine=()=>me[c]||(me[c]={});
const el=(t,cls,txt)=>{const e=document.createElement(t); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e;};
const btn=(txt,fn,cls="")=>{const b=el("button","btn "+cls,txt); b.type="button"; b.onclick=()=>{if(!busy) fn(b);}; return b;};
const MODEOPT={single:["เดี่ยว (Single)","Single"],double:["คู่ (Double)","Double"]};
const CLIPN={yes:["แสดงชื่อได้","Show my name"],blur:["เบลอชื่อ","Blur my name"],no:["ซ่อนชื่อและตัวละคร","Hide my name and avatar"]};
const pl=id=>d.ps.find(p=>p.id===id)||null;
const nm=id=>{const p=pl(id); return p?p.n:L("รอผู้ชนะ","TBD");};
const link=()=>location.origin+"/c/"+c;
const roundName=r=>{const n=d.size>>r; return n===2?L("ชิงชนะเลิศ","Final"):n===4?L("รอบรองชนะเลิศ","Semi-final"):L("รอบ "+n+" คน","Round of "+n);};
const ERR={"name taken":["มีคนใช้ชื่อนี้แล้ว","That name is taken"],"full":["ผู้สมัครเต็มแล้ว","Sign-ups are full"],"closed":["ปิดรับสมัครแล้ว","Sign-ups are closed"],"name":["ใส่ชื่อก่อน","Enter a name"],
  "need 2 players":["ต้องมีคนเช็กชื่อแล้วอย่างน้อย 2 คน","At least 2 checked-in players are needed"],"no reserve":["คนนี้ลงแทนไม่ได้","That player can't step in"],"too late":["คู่นี้ดราฟต์แล้ว เปลี่ยนตัวไม่ได้","This match has been drafted already"],"first round only":["เปลี่ยนตัวได้เฉพาะรอบแรก","Only in the first round"],"next match started":["คู่ถัดไปเริ่มแล้ว แก้ผลคู่นี้ไม่ได้","The next match has started, so this result is locked"],
  "no cup":["ไม่พบงานนี้ หรืองานหมดอายุแล้ว","Event not found or expired"],"match over":["คู่นี้จบแล้ว","This match is over"],"draft done":["ดราฟต์ของคู่นี้จบแล้ว","This draft is finished"],
  "storage not connected":["ระบบงานแข่งยังไม่พร้อม (ยังไม่ได้เชื่อมฐานข้อมูล)","Events aren't available (storage not connected)"]};
const errText=e=>{const m=ERR[e&&e.message]; return m?L(m[0],m[1]):L("ทำรายการไม่สำเร็จ ลองอีกครั้ง","That didn't work. Try again.");};

async function call(method,body,qs){
  const h={}, k=c&&me[c]; if(k&&k.tok) h["x-cup-tok"]=k.tok; if(k&&k.ref) h["x-cup-ref"]=k.ref; if(body) h["Content-Type"]="application/json";
  const r=await fetch(API+(qs?"?"+qs:""),{method,headers:h,cache:"no-store",body:body?JSON.stringify(body):undefined});
  let j=null; try{j=await r.json()}catch(e){}
  if(!r.ok){const e=new Error((j&&j.error)||"http "+r.status); e.status=r.status; throw e;}
  return j;
}
function take(j){ if(j.now) off=j.now-Date.now(); if(j.v) v=j.v; if(j.d){d=j.d; last=Date.now(); notice();} }
async function send(op,more){
  if(busy) return null; busy=true; page.classList.add("busy"); const k=mine();
  try{const j=await call("POST",{op,c,...(REFOPS.includes(op)?{ref:k.ref}:{tok:k.tok}),...more});
    // The answer to a referee's action carries no player id, and the other way round: ask once more when this device is both.
    if(k.ref&&k.tok){ j.d&&(v=""); const g=await call("GET",null,"c="+c+"&v="); Object.assign(j,{v:g.v,now:g.now,d:g.d}); }
    err=""; take(j); return j;}
  catch(e){toast(errText(e)); sfx("fail"); if(e.message==="no cup") gone(); return null;}
  finally{busy=false; page.classList.remove("busy"); draw(true); plan();}
}
const REFOPS=["note","sub","info","kick","here","start","restart","redraft","ok","set","unset","del"];
// Polling costs Redis commands: quick while things move, slow when quiet, none while the page is hidden.
const wait=()=>{const q=Date.now()-last; return q<45000?5000:q<300000?12000:25000;};
function plan(ms){clearTimeout(timer); if(c&&d&&!page.hidden&&!document.hidden&&d.phase!=="done") timer=setTimeout(poll,ms||wait());}
async function poll(){
  if(!c||page.hidden) return; clearTimeout(timer);
  try{const j=await call("GET",null,"c="+c+"&v="+v); const had=!!d; err=""; take(j); if(j.d||!had) draw();}
  catch(e){ if(e.message==="no cup"){gone(); return;} if(!d){err=errText(e); draw();} }
  plan();
}
function gone(){ delete me[c]; saveMe(); c=null; d=null; err=L("ไม่พบงานนี้ หรืองานหมดอายุแล้ว","Event not found or expired"); url(); draw(true); }
function url(){try{history.replaceState(null,"",c?"/?cup="+c:location.pathname)}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!page.hidden&&c) poll();});

/* ---------- page ---------- */
const css=document.createElement("style"); css.textContent=`
body.cupon .wrap,body.cupon #fab{display:none!important}
#cupPage{position:fixed;inset:0;z-index:9;overflow:auto;background:radial-gradient(90% 520px at 50% 0,rgba(122,60,190,.42),transparent) no-repeat,radial-gradient(var(--bezel2) 1.2px,transparent 1.6px) 0 0/14px 14px var(--bezel);padding:14px 14px 90px;-webkit-overflow-scrolling:touch}
#cupPage[hidden]{display:none} #cupPage.busy{cursor:progress} #cupPage.busy .btn{opacity:.6}
.cuw{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.cutop{display:flex;gap:8px;align-items:center;justify-content:space-between}
/* The hero is an arena at night: bunting, two spotlights, and a gold cup burning with a curse */
.cuh{position:relative;isolation:isolate;overflow:hidden;border:4px solid var(--ink);border-radius:18px;background:radial-gradient(60% 70% at 50% 62%,#6d35b5,transparent),linear-gradient(#1a1440,#351a63 74%,#130f2c 74%,#130f2c 75.5%,#a3141f 75.5%,var(--red));color:#fff;padding:44px 16px 18px;text-align:center;box-shadow:0 6px 0 #0b0f1c}
.cuh::before{content:"";position:absolute;inset:0 0 auto;height:34px;z-index:2;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 34'%3E%3Cg stroke='%231f2638' stroke-width='2.5' stroke-linejoin='round'%3E%3Cpath d='M4 2h32L20 29z' fill='%23f6c61c'/%3E%3Cpath d='M44 2h32L60 29z' fill='%23fff'/%3E%3Cpath d='M84 2h32l-16 27z' fill='%23d92b34'/%3E%3Cpath d='M124 2h32l-16 27z' fill='%239b5de5'/%3E%3C/g%3E%3Cpath d='M0 3h160' stroke='%231f2638' stroke-width='5'/%3E%3C/svg%3E") 50% 0/160px 34px repeat-x}
.cubeam{position:absolute;z-index:-1;top:-30px;width:150px;height:130%;background:linear-gradient(rgba(255,240,180,.42),rgba(255,240,180,0) 78%);clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);transform-origin:50% 0;animation:cubeam 5s ease-in-out infinite alternate}
.cubeam.l{left:-20px;--a:-34deg;--b:-14deg}.cubeam.r{right:-20px;--a:34deg;--b:14deg}@keyframes cubeam{from{transform:rotate(var(--a))}to{transform:rotate(var(--b))}}
.cutro{display:block;width:min(44vw,190px);margin:0 auto -6px}.cutro svg{display:block;width:100%;overflow:visible}.cutro .fl{transform-box:fill-box;transform-origin:50% 100%;animation:cufl 1.1s ease-in-out infinite alternate}.cutro .fl.b{animation-duration:.8s;animation-delay:-.4s}@keyframes cufl{from{transform:scale(1,.9) skewX(-3deg)}to{transform:scale(1.04,1.08) skewX(3deg)}}
.cuh.ev .cutro{width:min(30vw,128px);margin-bottom:8px}.cuchamp+.cucode{margin-top:18px}
.cuh .px{color:#fff;text-shadow:2px 2px 0 var(--ink)}.cuh h2{font-family:var(--display);font-size:clamp(24px,7vw,40px);line-height:1.2;margin:6px 0 4px;overflow-wrap:anywhere;text-wrap:balance;text-shadow:3px 3px 0 var(--ink)}
.cuh h2.cul{font-family:var(--px);font-weight:400;font-size:clamp(20px,7.2vw,50px);line-height:1.25;margin:10px 0 8px;color:#fff;text-shadow:.08em .08em 0 var(--ink),.14em .14em 0 var(--red2)}.cul b{font-weight:400;color:var(--yellow)}
.cuh p{margin:0;text-shadow:1px 1px 0 var(--ink)}.cust{display:inline-block;margin-top:10px;padding:4px 16px;border-radius:99px;border:3px solid var(--ink);background:var(--yellow);color:var(--ink);font-family:var(--display);font-weight:600}
.cucode{display:inline-block;padding:7px 14px;background:#fff6d6;color:var(--ink)!important;text-shadow:none!important;border:3px dashed var(--ink);border-radius:8px}
.cuchamp{position:relative;width:124px;height:124px;margin:4px auto 0}.cuchamp .cuf1{display:block;box-sizing:border-box;width:100%;height:100%;border:5px solid var(--yellow);box-shadow:0 0 0 4px var(--ink),0 0 34px 10px rgba(255,218,99,.6)}
.cuconf{position:absolute;inset:0;z-index:-1;pointer-events:none}.cuconf i{position:absolute;top:-14px;width:9px;height:15px;border:2px solid var(--ink);animation:cuconf 4s linear infinite}@keyframes cuconf{to{transform:translateY(440px) rotate(620deg)}}
@media(prefers-reduced-motion:reduce){.cubeam,.cutro .fl,.cuconf i{animation:none}.cubeam{transform:rotate(var(--b))}.cuconf{display:none}}
.cub h3::before{content:"";display:inline-block;width:15px;height:17px;margin-right:8px;vertical-align:-2px;background:linear-gradient(135deg,#fff3b8,#f2c94c 45%,#a87a1e);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)}
@media(min-width:820px){.cubr .cur.fin{justify-content:center}}
/* joining is a ticket: notches at the tear line, code on the stub */
#cupPage .cutk{position:relative;background-color:#fff3c4;overflow:visible}.cutk .curow{border-top:3px dashed var(--ink);padding-top:14px;margin-top:12px;position:relative}
.cutk .curow::before,.cutk .curow::after{content:"";position:absolute;top:-14px;width:24px;height:24px;border-radius:50%;background:var(--bezel);border:4px solid var(--ink);box-sizing:border-box}.cutk .curow::before{left:-32px;clip-path:inset(0 0 0 9px)}.cutk .curow::after{right:-32px;clip-path:inset(0 9px 0 0)}
.cutk input{font-family:var(--px)!important;letter-spacing:.12em;text-transform:uppercase}.cutk input::placeholder{font-family:var(--body);letter-spacing:0;text-transform:none}
.cub{padding:14px 16px}.cub h3{font-family:var(--display);font-size:19px;margin:0 0 6px}.cub p{margin:4px 0}
.cunow{background:#fff6d6;border-color:var(--ink)}.cunow h3{font-size:21px}
.curow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}.curow .btn{min-height:44px}
.cub .btn.go{background:var(--yellow);font-size:18px;font-weight:600}#cupPage .btn.on{background:var(--yellow);color:var(--ink)}.cuf+.btn{margin-top:14px}
.cuf{display:flex;flex-direction:column;gap:10px}.cuf label{display:flex;flex-direction:column;gap:3px;font-family:var(--display);font-weight:500}
.cuf input,.curow input{font:inherit;font-size:16px;padding:9px 10px;border:3px solid var(--ink);border-radius:8px;background:#fff;color:var(--ink);width:100%;min-width:0}
.curow input{flex:1 1 140px;width:auto}
.cuseg{display:flex;gap:6px;flex-wrap:wrap}.cuseg .btn{flex:1 1 auto;padding:8px 10px}
.cuinfo{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0}.cuinfo dt{color:var(--muted)}.cuinfo dd{margin:0;overflow-wrap:anywhere;font-weight:600}
.cuav{display:flex;gap:6px;overflow-x:auto;padding:4px 2px 8px}.cuav button{flex:0 0 58px;height:58px;padding:0;border:3px solid var(--edge);border-radius:12px;background:#fff;overflow:hidden;cursor:pointer}.cuav button.on{border-color:var(--red);box-shadow:0 0 0 3px var(--yellow)}.cuav svg{width:100%;height:100%;display:block}
.cupl{list-style:none;margin:0;padding:0;display:grid;gap:6px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.cupl li{display:flex;align-items:center;gap:8px;padding:6px 8px;border:2px solid var(--edge);border-radius:10px;background:#fff;min-width:0}
.cupl b{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.25}.cupl small{color:var(--muted);display:block;font-weight:400}.cupl .btn{padding:4px 9px;font-size:13px}
.cuf1{width:38px;height:38px;flex:0 0 38px;border-radius:50%;overflow:hidden;background:#dfe5f7;border:2px solid var(--ink)}.cuf1 svg{width:100%;height:100%;display:block}
.cubr{display:grid;gap:14px}@media(min-width:820px){.cubr{grid-template-columns:repeat(var(--n),minmax(0,1fr));align-items:center}.cubr .cur{display:flex;flex-direction:column;justify-content:space-around;height:100%;gap:12px}}
.cur h4{margin:0 auto 6px;font-family:var(--display);color:#fff;font-size:17px;text-align:center;background:var(--red);border:3px solid var(--ink);padding:3px 30px;clip-path:polygon(0 0,100% 0,calc(100% - 12px) 50%,100% 100%,0 100%,12px 50%)}.cur.fin h4{background:var(--yellow);color:var(--ink);font-size:20px}.cur.fin .cum:not(.sel){border-color:#c8901a;box-shadow:0 0 0 3px var(--yellow),0 0 26px rgba(255,218,99,.45)}.cur.fin .cutro{width:92px;margin:0 auto -4px}.cur{display:flex;flex-direction:column;gap:10px}
.cum{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;background:var(--screen);border:4px solid var(--ink);border-radius:12px;box-shadow:0 4px 0 #0b0f1c;overflow:hidden}
.cum:focus-visible{outline:3px solid var(--yellow);outline-offset:2px}.cum.me{border-color:var(--yellow)}.cum.sel{box-shadow:0 0 0 4px var(--yellow)}
.cumr{display:flex;align-items:center;gap:8px;padding:6px 10px;font-family:var(--display);font-weight:500}.cumr+.cumr{border-top:2px solid var(--edge)}
.cumr span:not(.cuf1){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cumr.w{background:#fff0b8;font-weight:700}.cumr.l{color:#767d94}.cumr.l .cuf1{filter:grayscale(1)}
.cumr i{font-style:normal;font-family:var(--px);font-size:14px}.cumr .cuf1{width:30px;height:30px;flex-basis:30px}
.cums{padding:4px 10px;background:#2a3150;color:#dfe6ff;font-size:13px;text-align:center}
.cut{display:grid;gap:12px}@media(min-width:720px){.cut{grid-template-columns:1fr 1fr}}
.cus{border:3px solid var(--ink);border-radius:12px;padding:10px;background:#fff}.cus h4{margin:0 0 8px;font-family:var(--display);font-size:17px;display:flex;gap:8px;align-items:center}.cus h4 span:not(.cuf1){flex:1;min-width:0;overflow-wrap:anywhere}
.cusl{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:15px;min-height:34px}.cusl em{font-style:normal;color:var(--muted);width:1.2em;text-align:right}
.cuty{padding:2px 12px;border-radius:99px;font-family:var(--display);font-weight:600;min-width:86px;text-align:center}.cusl strong{color:var(--red2)}.cusl u{text-decoration:none;color:#1d4fa8;font-weight:600;overflow-wrap:anywhere}
.cutime{font-family:var(--px);font-size:24px;margin:6px 0}.cutime.over{color:var(--red)}
.curul{padding-left:20px;margin:6px 0}.curul li{margin:4px 0}
.cuerr{background:#ffe1e1;border:3px solid var(--red);border-radius:10px;padding:8px 12px;margin:0}
.cufan{color:#aab4d6;font-size:13px;text-align:center;margin:4px 0}
#cupBar{position:fixed;left:0;right:0;bottom:0;z-index:9;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;padding:12px 12px calc(12px + env(safe-area-inset-bottom,0px));background:#fff0b8;border-top:4px solid var(--ink);font-family:var(--display);font-weight:600;color:var(--ink)}
#cupBar[hidden]{display:none}#cupBar .btn{background:var(--red);color:#fff;font-size:17px}
body.cupm #resetTop,body.cupm #modeBtn,body.cupm #undo,body.cupm #fabUndo,body.cupm #linkBtn,body.cupm #rkStart,body.cupm #reset,body.cupm #mMode,body.cupm #mLink,body.cupm #trainerBtn,body.cupm .surr,body.cupm #timer,body.cupm #win{display:none!important}
#cupBar .cutime{margin:0 6px;font-size:20px}
body.cupdone #fab{display:none!important}
body.cupon #netToast{bottom:170px}#cupPage{padding-bottom:0}#cupPage .cuw{padding-bottom:150px}
.cunx{position:sticky;bottom:0;margin:0 -14px;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));background:#fff0b8;border-top:4px solid var(--ink);display:flex;flex-direction:column;align-items:center;gap:8px;z-index:2}
.cunx p{margin:0;font-family:var(--display);font-weight:500;text-align:center;line-height:1.4;overflow-wrap:anywhere}.cunx b{color:var(--red2)}.cunx.wait{background:#dfe6ff}
#cupPage .cunx .btn{background:var(--red);color:#fff;font-size:19px;font-weight:600;min-height:52px;width:min(100%,440px);animation:cunx 1.4s ease-in-out infinite}@keyframes cunx{50%{box-shadow:0 3px 0 var(--ink),0 0 0 6px rgba(217,43,52,.3)}}@media(prefers-reduced-motion:reduce){#cupPage .cunx .btn{animation:none}}
.cunote{background:#ffe9c7}.cunote p{font-size:17px;overflow-wrap:anywhere}
.cusp{list-style:none;display:flex;margin:0;padding:10px 4px;background:#2a3150;border:4px solid var(--ink);border-radius:14px;color:#c4cdf0}.cusp li{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;font-family:var(--display);font-size:12.5px;text-align:center;line-height:1.2}
.cusp i{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#454f7a;color:#fff;font-weight:600;font-size:15px}.cusp .ok i{background:var(--green)}.cusp .on{color:#fff;font-weight:600}.cusp .on i{background:var(--yellow);color:var(--ink);box-shadow:0 0 0 4px rgba(246,198,28,.35)}
.cuhow ol{list-style:none;margin:8px 0;padding:0;display:grid;gap:10px}@media(min-width:720px){.cuhow ol{grid-template-columns:1fr 1fr}}.cuhow li{display:flex;gap:10px;background:#fff;border:2px solid var(--edge);border-radius:10px;padding:8px 10px}.cuhow li>i{font-style:normal;font-size:26px;line-height:1.2}.cuhow li b{font-family:var(--display)}.cuhow li p{margin:0;line-height:1.45}
#cupTip{position:fixed;inset:0;z-index:12;display:grid;place-items:center;padding:16px;background:rgba(14,18,32,.88)}#cupTip .box{max-width:460px;padding:18px}#cupTip h2{margin:0 0 8px;font-family:var(--display);font-size:22px}#cupTip ol{margin:0 0 14px;padding-left:24px}#cupTip li{margin:8px 0;line-height:1.5}#cupTip .btn{width:100%;font-size:18px;min-height:50px;background:var(--yellow)}
`; document.head.append(css);
const page=el("main"); page.id="cupPage"; page.hidden=true; document.body.append(page);
const bar=el("div"); bar.id="cupBar"; bar.hidden=true; document.body.append(bar);

const face=av=>{const f=el("span","cuf1"); f.innerHTML=avatarSVG(+av||0); return f;};
const box=(title,cls="")=>{const b=el("section","box cub "+cls); if(title) b.append(el("h3","",title)); return b;};
const seg=(opts,cur,fn)=>{const s=el("div","cuseg"); for(const [k,t] of opts){const b=btn(t,()=>{fn(k); sfx("select"); draw(true);},k===cur?"on":""); b.setAttribute("aria-pressed",String(k===cur)); s.append(b);} return s;};
const field=(label,val,max,on,ph)=>{const l=el("label","",label), i=el("input"); i.value=val||""; i.maxLength=max; i.placeholder=ph||""; i.oninput=()=>on(i.value); l.append(i); return l;};
const DISCORD="https://discord.gg/6J2jbmmP7c";
const dcLink=()=>{const a=el("a","btn dc"); a.append($("dcBtn").querySelector("svg").cloneNode(true),el("span","",L("เข้า Discord ของ CHOICE","Join the CHOICE Discord"))); a.href=DISCORD; a.target="_blank"; a.rel="noopener noreferrer"; return a;};
const para=(t,cls)=>el("p",cls||"",t);
function contact(){ const t=d.info.contact; if(!t) return null; if(/^https:\/\/[^\s"'<>]+$/.test(t)){const a=el("a","",t); a.href=t; a.target="_blank"; a.rel="noopener noreferrer"; return a;} return el("span","",t); }

function draw(force){
  if(page.hidden) return;
  // Someone typing keeps their field: the redraw waits until they leave it.
  const a=document.activeElement; if(!force&&a&&a.tagName==="INPUT"&&page.contains(a)){dirty=true; return;}
  dirty=false; const y=page.scrollTop, w=el("div","cuw"); 
  const top=el("div","cutop"); top.append(btn(L("← กลับหน้าเกม","← Back to the game"),close)); if(c) top.append(btn(L("🏆 งานอื่น","🏆 Other events"),()=>{c=null; d=null; sel=null; err=""; url(); draw(true);})); w.append(top);
  if(err) w.append(para(err,"cuerr"));
  NEXT=null; if(!c) home(w); else if(!d) w.append(box(L("กำลังโหลดงานแข่ง…","Loading the event…"))); else event(w);
  w.append(para(L("งานแฟนเมด จัดกันเองระหว่างผู้เล่น Nintendo, The Pokémon Company และ Game Freak ไม่ได้เป็นผู้สนับสนุนหรือเกี่ยวข้อง","Fan-made events run by players. Nintendo, The Pokémon Company and Game Freak are not sponsors of or affiliated with them."),"cufan"));
  page.replaceChildren(w); const nb=c&&d?nextBar():null; if(nb) page.append(nb); page.scrollTop=y; clock();
}
page.addEventListener("focusout",()=>{if(dirty) setTimeout(()=>draw(),60);});

/* The CHOICE Cup: a gold cup with the game's own ? badge on it, lit by curse fire. Drawn for this site. */
let TRN=0;
function trophy(){
  const k="cut"+(++TRN), s=el("span","cutro"), o='stroke="#1f2638" stroke-linejoin="round" stroke-linecap="round"';
  s.setAttribute("aria-hidden","true");
  s.innerHTML='<svg viewBox="0 0 200 206"><defs><linearGradient id="'+k+'g"><stop offset="0" stop-color="#b57d14"/><stop offset=".22" stop-color="#ffe58a"/><stop offset=".5" stop-color="#f6c61c"/><stop offset=".82" stop-color="#d89a17"/><stop offset="1" stop-color="#94640e"/></linearGradient><radialGradient id="'+k+'r" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ff7a80"/><stop offset=".5" stop-color="#d92b34"/><stop offset="1" stop-color="#7d0f17"/></radialGradient></defs>'
  +'<path class="fl" d="M56 62C44 44 56 34 54 16C68 24 70 34 72 40C78 28 88 20 86 2C106 14 112 28 112 40C118 34 122 26 120 16C138 28 152 44 144 62Z" fill="#8b3fe0" '+o+' stroke-width="5"/><path class="fl b" d="M72 62C66 52 74 46 74 38C84 42 86 48 88 52C92 44 100 38 98 26C112 36 114 44 114 52C118 48 120 44 120 40C130 48 132 56 128 62Z" fill="#d9a6ff"/>'
  +'<path d="M50 72C14 62 10 110 62 118M150 72C186 62 190 110 138 118" fill="none" '+o+' stroke-width="19"/><path d="M50 72C14 62 10 110 62 118M150 72C186 62 190 110 138 118" fill="none" stroke="#f2bf2a" stroke-width="10" stroke-linecap="round"/>'
  +'<path d="M90 138H110L114 166H86Z" fill="url(#'+k+'g)" '+o+' stroke-width="5"/><path d="M44 60H156C156 106 140 146 100 146C60 146 44 106 44 60Z" fill="url(#'+k+'g)" '+o+' stroke-width="5"/><path d="M57 74C59 100 66 118 78 129" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="6" stroke-linecap="round"/>'
  +'<rect x="38" y="52" width="124" height="16" rx="8" fill="url(#'+k+'g)" '+o+' stroke-width="5"/><path d="M68 164H132L140 180H60Z" fill="url(#'+k+'g)" '+o+' stroke-width="5"/><rect x="48" y="178" width="104" height="25" rx="5" fill="#2a3150" '+o+' stroke-width="5"/><rect x="66" y="185" width="68" height="11" rx="2" fill="#f6c61c"/>'
  +'<polygon points="'+hexPts(31,100,102)+'" fill="#fff0b0" '+o+' stroke-width="4"/><polygon points="'+hexPts(24,100,102)+'" fill="url(#'+k+'r)" '+o+' stroke-width="3"/><text x="100" y="114" text-anchor="middle" font-family="Mitr,sans-serif" font-weight="600" font-size="34" fill="#fff" stroke="#1f2638" stroke-width="3" paint-order="stroke">?</text>'
  +'<path d="M146 76l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff" '+o+' stroke-width="2"/></svg>';
  return s;
}
const beams=h=>h.prepend(el("span","cubeam l"),el("span","cubeam r"));
function confetti(){ const s=el("span","cuconf"), C=["#f6c61c","#d92b34","#2c68d6","#35b565","#9b5de5","#fff"]; for(let i=0;i<16;i++){const p=el("i"); p.style.cssText="left:"+(i*6.3+1)+"%;background:"+C[i%6]+";animation-delay:"+(-(i*1.37%4)).toFixed(2)+"s;animation-duration:"+(3.4+i%4*.5)+"s"; s.append(p);} return s; }

/* ---------- home: join by code, my events, create ---------- */
const N={name:"CHOICE Cup",when:"",prize:"",contact:"",cap:8,bo:3,fmt:"single"}; let making=false;
function home(w){
  const h=el("header","cuh"); const lg=el("h2","cul","CHOICE "); lg.append(el("b","","CUP")); beams(h); h.append(trophy(),lg,para(L("จัดงานแข่ง 4 หรือ 8 คน ส่งลิงก์เดียว สมัคร ดราฟต์ และดูสายได้ครบ","Run a 4 or 8 player event from one link: sign-ups, drafts and the live bracket"))); w.append(h);
  const j=box(L("เข้าร่วมงาน","Join an event"),"cutk"), r=el("div","curow"), i=el("input"); i.placeholder=L("รหัสงาน 5 ตัว","5-letter event code"); i.maxLength=6; i.autocomplete="off"; i.setAttribute("aria-label",i.placeholder);
  const go=()=>{const x=i.value.toUpperCase().replace(/[^A-Z0-9]/g,""); if(x.length<4){toast(L("ใส่รหัสงานก่อน","Enter the event code")); return;} open(x);};
  i.onkeydown=e=>{if(e.key==="Enter") go();}; r.append(i,btn(L("เข้างาน","Open"),go,"go")); j.append(r); w.append(j);
  const keys=Object.keys(me).filter(k=>me[k]&&(me[k].tok||me[k].ref));
  if(keys.length){const b=box(L("งานของฉัน","My events")), q=el("div","curow"); keys.slice(-8).reverse().forEach(k=>q.append(btn((me[k].ref?"📋 ":"🎮 ")+(me[k].name||"CHOICE Cup")+" · "+k,()=>open(k)))); b.append(q); w.append(b);}
  const m=box(L("จัดงานใหม่","Create an event"));
  if(!making) m.append(para(L("คุณจะเป็นกรรมการของงาน และลงแข่งเองด้วยก็ได้","You become the referee, and you can play in it too.")),btn(L("🏆 สร้างงานแข่ง","🏆 Create an event"),()=>{making=true; draw(true);},"go"));
  else m.append(form(N,true),btn(L("🏆 สร้างงานและรับลิงก์","🏆 Create and get the link"),create,"go"));
  w.append(m);
  const q=box(L("หาเพื่อนแข่ง","Find players")), z=el("div","curow"); q.append(para(L("หาคู่เล่น ถามกติกา และดูประกาศงานแข่งได้ใน Discord","Find opponents, ask about the rules and see event news on Discord."))); z.append(dcLink()); q.append(z); w.append(q);
}
function form(o,all){
  const f=el("div","cuf");
  f.append(field(L("ชื่องาน","Event name"),o.name,40,x=>o.name=x),
    field(L("วันและเวลา","Date and time"),o.when,60,x=>o.when=x,L("เช่น เสาร์ 9 ม.ค. 13:00 น.","e.g. Sat 9 Jan, 1 pm")),
    field(L("รางวัล (ไม่มีก็เว้นว่าง)","Prize (optional)"),o.prize,80,x=>o.prize=x),
    field(L("ช่องทางส่งแคปทีม: ลิงก์ Discord หรือ LINE","Where to send team screenshots: a Discord or LINE link"),o.contact,200,x=>o.contact=x,"https://"));
  if(o.contact!==DISCORD) f.append(btn(L("💬 ใช้ Discord ของ CHOICE","💬 Use the CHOICE Discord"),()=>{o.contact=DISCORD; sfx("select"); draw(true);}));
  if(all){ const g=(t,s)=>{const x=el("div"); x.append(para(t),s); f.append(x);};
    g(L("จำนวนผู้เล่น","Players"),seg([[4,L("4 คน","4")],[8,L("8 คน","8")]],o.cap,x=>o.cap=x));
    g(L("แบทเทิล","Battle format"),seg(Object.keys(MODEOPT).map(k=>[k,L(...MODEOPT[k])]),o.fmt,x=>o.fmt=x));
    g(L("แต่ละคู่","Each match"),seg([[1,L("เกมเดียว","Best of 1")],[3,"Best of 3"]],o.bo,x=>o.bo=x)); }
  return f;
}
async function create(){
  busy=true; page.classList.add("busy");
  try{const j=await call("POST",{op:"create",...N}); me[j.code]={ref:j.ref,name:N.name}; saveMe(); making=false; busy=false; page.classList.remove("busy"); sfx("badge"); await open(j.code);}
  catch(e){busy=false; page.classList.remove("busy"); toast(errText(e)); sfx("fail");}
}

/* ---------- one event ---------- */
function event(w){
  const i=d.info, st={signup:L("เปิดรับสมัคร","Sign-ups open"),live:L("กำลังแข่ง","Live"),done:L("จบแล้ว","Finished")}[d.phase], k=mine();
  if(k.name!==i.name&&(k.tok||k.ref)){k.name=i.name; saveMe();}
  NEXT=nextFor(); const h=el("header","cuh ev"); beams(h); if(d.champ&&pl(d.champ)){const q=el("div","cuchamp"); q.append(face(pl(d.champ).av)); h.append(confetti(),q);} else h.append(trophy()); h.append(el("div","px cucode","EVENT "+c),el("h2","",i.name)); if(i.when) h.append(para("📅 "+i.when)); h.append(el("span","cust",d.champ?"🏆 "+L("แชมป์: ","Champion: ")+nm(d.champ):st)); w.append(h);
  if(d.note){ const a=box("","cunote"); a.append(el("b","",L("📢 ประกาศ","📢 Announcement")),para(d.note.t)); w.append(a); }
  if(howto) w.append(howBox()); path(w); now(w); if(sel!=null&&d.ms[sel]) match(w,sel);
  if(d.ms.length) bracket(w);
  if(d.phase==="signup") players(w);
  const s=box(L("รายละเอียดงาน","Event details")), dl=el("dl","cuinfo"), add=(a,b)=>{if(b){dl.append(el("dt","",a)); const x=el("dd"); x.append(b); dl.append(x);}};
  add(L("รูปแบบ","Format"),L("ดราฟต์ Cursed Draft แล้วแบทเทิล","Cursed Draft, then ")+L(...MODEOPT[i.fmt])+(i.bo===3?" · Best of 3":L(" · เกมเดียว"," · Best of 1")));
  add(L("ผู้เล่น","Players"),d.ps.length+"/"+i.cap+L(" คน แพ้คัดออก"," · single elimination")); add(L("รางวัล","Prize"),i.prize); add(L("ส่งแคปทีม","Screenshots"),contact());
  s.append(dl); const r=el("div","curow"); r.append(btn(L("📋 คัดลอกลิงก์งาน","📋 Copy event link"),()=>copyText(link())));
  if(navigator.share) r.append(btn(L("📤 ชวนเพื่อน","📤 Invite"),()=>navigator.share({title:i.name,text:L("มาแข่ง ","Join ")+i.name+L(" กัน! สมัครในลิงก์นี้"," with me! Sign up here:"),url:link()}).catch(()=>{})));
  r.append(btn(L("📘 วิธีแข่ง","📘 How to play"),()=>{howto=!howto; draw(true); page.scrollTop=0;})); r.append(btn(rules?L("📖 ซ่อนกติกา","📖 Hide rules"):L("📖 อ่านกติกา","📖 Read the rules"),()=>{rules=!rules; draw(true);})); s.append(r); if(rules) s.append(ruleText()); w.append(s);
  if(d.phase!=="signup") players(w);
  if(d.ref) refTools(w);
}
const seatOf=m=>d.me&&(m.a===d.me?"a":m.b===d.me?"b":null);
const myMatch=()=>d.ms.findIndex(m=>seatOf(m)&&!m.w);
function status(m){
  if(m.bye) return L("ผ่านเข้ารอบเลย","Bye"); if(m.w) return L("จบแล้ว","Finished"); if(!m.a||!m.b) return L("รอผู้เล่น","Waiting for players");
  if(m.rep) return L("รอยืนยันผล ","Score to confirm: ")+m.rep.a+":"+m.rep.b;
  if(!m.draft) return m.room&&m.room.in?L("กำลังดราฟต์","Drafting"):L("รอเข้าห้องดราฟต์","Ready to draft");
  return (m.ok||"").length>1?L("กำลังแบทเทิล","Battling"):L("จัดทีม / ตรวจทีม","Building / team check");
}
/* The player's path: where they are, what to press now and what comes after. The bar at the bottom always holds that one button. */
const STEPS=[["สมัคร","Sign up"],["เช็กชื่อ","Check in"],["ดราฟต์","Draft"],["จัดทีม","Build"],["แบทเทิล","Battle"],["ส่งผล","Score"]];
const HOW=[["🎮","สมัคร","ใส่ชื่อในเกม เลือกตัวละคร แล้วกด “สมัครแข่ง”","Sign up","Enter your in-game name, pick an avatar, press “Sign up”."],
  ["🙋","เช็กชื่อ","ถึงวันแข่ง เปิดลิงก์นี้แล้วกด “ฉันมาแล้ว” จากนั้นรอผู้ดูแลจับสลาก","Check in","On the day, open this link, press “I'm here” and wait for the draw."],
  ["🎴","ดราฟต์","กด “เข้าห้องดราฟต์” ในห้องให้กดปุ่มใหญ่ด้านล่างไปเรื่อยๆ จบแล้วกด “กลับหน้างาน”","Draft","Press “Enter the draft room”. In the room, keep pressing the big button at the bottom, then “Back to the event”."],
  ["🛠","จัดทีม","จัดทีมใน Pokémon Champions ตามธาตุที่ได้ใน 10 นาที (เว็บนับเวลาให้เอง) แล้วส่งแคปให้กรรมการ","Build","Build the team in Pokémon Champions from your types in 10 minutes, then send the referee a screenshot."],
  ["⚔","แบทเทิล","กรรมการให้ผ่านแล้ว ฝ่ายหนึ่งเปิดห้องในเกมและใส่ Room ID ในเว็บ อีกฝ่ายเข้าตามเลขนั้น","Battle","Once approved, one side opens the in-game room and enters its Room ID here. The other side joins with it."],
  ["📨","ส่งผล","แข่งจบกดผลที่ได้ อีกฝ่ายกดยืนยัน ชนะแล้วกลับไปขั้นดราฟต์ของรอบถัดไป","Score","Press the score. The other side confirms it. If you win, it's back to the draft for the next round."]];
let NEXT=null, howto=false;   // NEXT = {s: step 0-5, say, then, label, fn}: rebuilt on every draw
const toCard=()=>{const x=page.querySelector(".cunow"); if(x) x.scrollIntoView({behavior:"smooth",block:"start"}); const i=x&&x.querySelector("input"); if(i) setTimeout(()=>i.focus(),350);};
function nextFor(){
  const p=d.me&&pl(d.me), T_=i=>L(...STEPS[i]), n=(s,say,label,fn)=>({s,say,label,fn});
  if(d.phase==="done") return null;
  if(!p){ if(d.phase!=="signup") return d.ref?refNext():null; if(d.ref) return refNext(); return d.ps.length>=d.info.cap+2?null:n(0,L("ใส่ชื่อ เลือกตัวละคร แล้วกดสมัคร","Enter a name, pick an avatar, sign up"),L("👆 ไปที่ช่องสมัคร","👆 Go to the sign-up form"),toCard); }
  if(d.phase==="signup") return p.here?n(1,L("รอผู้ดูแลจับสลาก ยังไม่ต้องกดอะไร","Wait for the draw. Nothing to press yet.")):n(1,L("ถึงวันแข่งแล้วกดปุ่มนี้","Press this on the day"),L("🙋 ฉันมาแล้ว","🙋 I'm here"),()=>send("me",{here:true}));
  const k=myMatch(); if(k<0) return d.ref?refNext():null;
  const m=d.ms[k], s=seatOf(m), foe=nm(s==="a"?m.b:m.a), ok=m.ok||"";
  if(!m.a||!m.b) return n(2,L("ผ่านเข้ารอบแล้ว! รอคู่แข่งจากอีกคู่ ยังไม่ต้องกดอะไร","You're through! Wait for the other match. Nothing to press yet."));
  if(!m.draft) return n(2,L("ถึงตาคุณแล้ว พบ ","Your turn, vs ")+foe,L("🎴 เข้าห้องดราฟต์","🎴 Enter the draft room"),()=>enter(k));
  if(m.rep) return m.rep.by===s?n(5,L("ส่งผลแล้ว รอ "+foe+" ยืนยัน ยังไม่ต้องกดอะไร","Score sent. Wait for "+foe+" to confirm.")):n(5,L("คู่แข่งส่งผลมาแล้ว ตรวจแล้วกดยืนยัน","Your opponent sent the score. Check and confirm it."),L("👆 ไปยืนยันผล","👆 Go and confirm"),toCard);
  if(!ok.includes(s)) return n(3,L("จัดทีมในเกมตามธาตุที่ได้ แล้วส่งแคปให้กรรมการ","Build your team in the game, then send the referee a screenshot"),/^https:/.test(d.info.contact)?L("📤 เปิดที่ส่งแคป","📤 Open where to send it"):L("👆 ดูทีมของฉัน","👆 See my team"),()=>/^https:/.test(d.info.contact)?window.open(d.info.contact,"_blank","noopener,noreferrer"):(sel=k,draw(true),page.querySelector(".cumatch")?.scrollIntoView({behavior:"smooth"})));
  if(ok.length<2) return n(3,L("ทีมคุณผ่านแล้ว รอตรวจทีมของ "+foe+" ยังไม่ต้องกดอะไร","Your team is approved. Waiting for "+foe+"'s check."));
  if(!m.gid) return s==="a"?n(4,L("เปิดห้องในเกม (Private Battles → Make a Room) แล้วใส่ Room ID","Open the in-game room (Private Battles → Make a Room) and enter its Room ID"),L("👆 ไปใส่ Room ID","👆 Enter the Room ID"),toCard):n(4,L("รอ "+foe+" ส่ง Room ID ยังไม่ต้องกดอะไร","Wait for "+foe+" to send the Room ID."));
  return n(4,s==="b"?L("เข้าห้องในเกมด้วย Room ID ","Join the in-game room: ")+m.gid+L(" แข่งจบแล้วกดส่งผล"," · then send the score"):L("แข่งในเกมได้เลย จบแล้วกลับมากดส่งผล","Battle in the game, then come back and send the score"),L("👆 ไปส่งผล","👆 Send the score"),toCard);
}
function refNext(){
  const n=(say,label,fn)=>({s:-1,say,label,fn}), here=d.ps.filter(p=>p.here).length;
  if(d.phase==="signup") return here>=2?n(L("ผู้ดูแล: มาแล้ว "+here+" คน ครบเมื่อไรกดจับสลาก","Organiser: "+here+" here. Draw when everyone is in."),L("👇 ไปจับสลาก","👇 Go to the draw"),()=>page.querySelector(".cutools")?.scrollIntoView({behavior:"smooth"})):n(L("ผู้ดูแล: ส่งลิงก์งานให้ผู้เล่นสมัครและเช็กชื่อ","Organiser: send players the event link"),L("📋 คัดลอกลิงก์งาน","📋 Copy event link"),()=>copyText(link()));
  const k=d.ms.findIndex(m=>!m.w&&m.draft&&(m.rep||(m.ok||"").length<2)); if(k<0) return n(L("ผู้ดูแล: ยังไม่มีงานค้าง","Organiser: nothing waiting"));
  return n(L("ผู้ดูแล: คู่ ","Organiser: match ")+(k+1)+(d.ms[k].rep?L(" รอยืนยันผล"," needs its score confirmed"):L(" รอตรวจทีม"," needs a team check")),L("👉 ไปที่คู่นี้","👉 Go to it"),()=>{sel=k; draw(true); page.querySelector(".cumatch")?.scrollIntoView({behavior:"smooth"});});
}
function path(w){ if(!NEXT||NEXT.s<0) return; const o=el("ol","cusp"); STEPS.forEach((x,i)=>{const li=el("li",i<NEXT.s?"ok":i===NEXT.s?"on":"",""); li.append(el("i","",i<NEXT.s?"✓":String(i+1)),el("span","",L(...x))); if(i===NEXT.s) li.setAttribute("aria-current","step"); o.append(li);}); w.append(o); }
function nextBar(){ if(!NEXT) return null; const b=el("div","cunx"+(NEXT.fn?"":" wait")), t=el("p"); b.setAttribute("role","status");
  t.append(el("b","",NEXT.s<0?"":L("ขั้นที่ ","Step ")+(NEXT.s+1)+"/6 · "),document.createTextNode((NEXT.fn?"":"⏳ ")+NEXT.say)); b.append(t); if(NEXT.fn) b.append(btn(NEXT.label,NEXT.fn,"go")); return b; }
function howBox(){ const b=box(L("📘 วิธีแข่ง ทำตาม 6 ขั้นนี้","📘 How to play: 6 steps"),"cuhow"), o=el("ol"); HOW.forEach((h,i)=>{const li=el("li"); li.append(el("i","",h[0]),el("div")); li.lastChild.append(el("b","",(i+1)+". "+L(h[1],h[3])),el("p","",L(h[2],h[4]))); o.append(li);}); b.append(o,para(L("ไม่ต้องจำครับ แถบด้านล่างจะบอกปุ่มที่ต้องกดในแต่ละขั้นเสมอ","No need to memorise it: the bar at the bottom always shows the next button.")),btn(L("เข้าใจแล้ว เริ่มเลย","Got it"),()=>{howto=false; me.seen=1; saveMe(); sfx("select"); draw(true); page.scrollTop=0;},"go")); return b; }
// The one thing this person should do next.
function now(w){
  const b=box("","cunow"), p=d.me&&pl(d.me);
  const say=(h,t)=>{b.append(el("h3","",h)); if(t) b.append(para(t));};
  if(d.phase==="done"){ say(d.champ===d.me?L("🏆 คุณคือแชมป์!","🏆 You are the champion!"):L("🏆 แชมป์คือ ","🏆 The champion is ")+nm(d.champ),L("ทำคลิปสรุปงานไว้แชร์ได้เลย","Make a recap clip to share.")); clipBtn(b); }
  else if(d.phase==="signup"){
    if(!p){ joinForm(b); }
    else{ const idx=d.ps.indexOf(p), spare=idx>=d.info.cap; say(spare?L("คุณเป็นตัวสำรองคนที่ ","You are reserve #")+(idx-d.info.cap+1):L("✅ สมัครแล้ว ในชื่อ ","✅ You're in as ")+p.n,
        p.here?L("เช็กชื่อแล้ว รอกรรมการจับสลาก เปิดหน้านี้ไว้ได้เลย","Checked in. Wait here for the draw."):L("ถึงวันแข่งแล้วกด “ฉันมาแล้ว” ก่อนจับสลาก","On the day, press “I'm here” before the draw."));
      const r=el("div","curow"); r.append(btn(p.here?L("✓ มาแล้ว","✓ Here"):L("🙋 ฉันมาแล้ว","🙋 I'm here"),()=>send("me",{here:!p.here}),p.here?"on":"go"),
        btn(L("ถอนตัว","Withdraw"),async()=>{if(confirm(L("ถอนตัวจากงานนี้?","Withdraw from this event?"))&&await send("quit")){delete mine().tok; saveMe(); v=""; poll();}})); b.append(r); clipPick(b,p); }
  }else{
    const k=myMatch(); 
    if(k>=0){ const key=k+(d.ms[k].draft?"d":""); if(auto!==key){auto=key; sel=d.ms[k].draft?k:null;} step(b,k); }
    else if(p) say(L("คุณตกรอบแล้ว ขอบคุณที่มาแข่ง!","You're out. Thanks for playing!"),L("ดูสายสดและทำคลิปแมตช์ของคุณได้ด้านล่าง","Follow the bracket and make a clip of your match below."));
    else if(!d.ref) say(L("👀 คุณกำลังชมงานนี้","👀 You're watching"),L("แตะคู่ในสายเพื่อดูทีม หรือเข้าไปดูดราฟต์สด","Tap a match to see the teams or watch the draft live."));
  }
  if(d.ref&&d.phase==="live"){ const t=[]; d.ms.forEach((m,k)=>{ if(m.w||!m.draft) return; const n=2-(m.ok||"").length; if(m.rep) t.push([k,L("ยืนยันผล ","Confirm score ")+m.rep.a+":"+m.rep.b]); else if(n) t.push([k,L("ตรวจทีม "+n+" คน","Check "+n+" team"+(n>1?"s":""))]); });
    b.append(el("h3","",t.length?L("📋 งานของกรรมการ","📋 Referee to-do"):L("📋 กรรมการ: ยังไม่มีงานค้าง","📋 Referee: nothing waiting"))); const r=el("div","curow"); t.forEach(([k,x])=>r.append(btn(L("คู่ ","Match ")+(k+1)+" · "+x,()=>{sel=k; draw(true); page.querySelector(".cumatch")?.scrollIntoView({behavior:"smooth"});},sel===k?"on":""))); b.append(r); }
  if(b.childNodes.length) w.append(b);
}
function joinForm(b){
  if(d.ps.length>=d.info.cap+2){b.append(el("h3","",L("ผู้สมัครเต็มแล้ว","Sign-ups are full"))); return;}
  b.append(el("h3","",d.ps.length>=d.info.cap?L("สมัครเป็นตัวสำรอง","Sign up as a reserve"):L("สมัครแข่ง (ฟรี)","Sign up (free)")));
  if(F.av==null){F.av=avOf("A"); const n=ownName("A"); if(!F.name) F.name=/^(ผู้เล่น|Player) [AB]$/.test(n)?avName(F.av):n;}
  const f=el("div","cuf"); f.append(field(L("ชื่อในเกม","In-game name"),F.name,20,x=>F.name=x));
  const a=el("div","cuav"); AV_NAMES.forEach((_,i)=>{const x=el("button",F.av===i?"on":""); x.type="button"; x.innerHTML=avatarSVG(i); x.title=avName(i); x.setAttribute("aria-label",avName(i)); x.onclick=()=>{const auto=!F.name||AV_NAMES.includes(F.name); F.av=i; if(auto) F.name=avName(i); sfx("select"); const s=a.scrollLeft; draw(true); page.querySelector(".cuav").scrollLeft=s;}; a.append(x);}); f.append(a);
  const cl=el("div"); cl.append(para(L("ผู้ดูแลอัดคลิปได้ทุกคู่ ในคลิปให้แสดงคุณแบบไหน","The organiser may record every match. How should you appear in clips?")),seg(Object.keys(CLIPN).map(k=>[k,L(...CLIPN[k])]),F.clip,x=>F.clip=x)); f.append(cl);
  f.append(btn(L("🎮 สมัครแข่ง","🎮 Sign up"),async()=>{const j=await send("join",{name:F.name,av:F.av,clip:F.clip}); if(j&&j.tok){mine().tok=j.tok; saveMe(); sfx("badge"); v=""; await poll();}},"go"),
    para(L("ชื่อ ตัวละคร และคำตอบเรื่องคลิปจะเห็นได้ทุกคนที่มีลิงก์ และลบเองใน 30 วันหลังงานหยุดเคลื่อนไหว อายุต่ำกว่า 18 ปีให้ผู้ปกครองรับทราบก่อน","Anyone with the link can see your name, avatar and clip choice. They're deleted 30 days after the event goes quiet. Under 18? Tell a parent first.")));
  b.append(f);
}
function clipPick(b,p){ b.append(para(L("ในคลิปให้แสดงคุณแบบไหน","How you appear in clips")),seg(Object.keys(CLIPN).map(k=>[k,L(...CLIPN[k])]),p.clip,x=>send("me",{clip:x}))); }
function step(b,k){
  const m=d.ms[k], s=seatOf(m), foe=nm(s==="a"?m.b:m.a), say=(h,t)=>{b.append(el("h3","",h)); if(t) b.append(para(t));}, r=el("div","curow");
  if(!m.a||!m.b){say(L("ผ่านเข้า"+roundName(m.r)+"แล้ว!","You're in the "+roundName(m.r)+"!"),L("รอผู้ชนะอีกคู่ หน้านี้จะอัปเดตเอง","Waiting for the other match. This page updates itself.")); return;}
  if(!m.draft){ const inn=m.room&&m.room.in.includes(s==="a"?"b":"a"); say(L("⚔ คู่ของคุณ: พบ ","⚔ Your match: vs ")+foe,inn?L("คู่แข่งอยู่ในห้องแล้ว เข้าไปดราฟต์ได้เลย!","Your opponent is in the room. Go draft!"):L("กดเข้าห้องดราฟต์ ระบบจัดที่นั่งให้ ไม่ต้องส่งรหัส","Enter the draft room. Seats are set for you, no code needed."));
    r.append(btn(L("🎴 เข้าห้องดราฟต์","🎴 Enter the draft room"),()=>enter(k),"go")); b.append(r); return; }
  const ok=(m.ok||"");
  if(m.rep){ const mineRep=m.rep.by===s; say(mineRep?L("ส่งผลแล้ว รอ "+foe+" หรือกรรมการยืนยัน","Score sent. Waiting for "+foe+" or a referee."):foe+L(" ส่งผลมา "," reported ")+(s==="a"?m.rep.a+" : "+m.rep.b:m.rep.b+" : "+m.rep.a)+L(" (คุณ : คู่แข่ง)"," (you : them)")); if(!mineRep){r.append(btn(L("✅ ถูกต้อง","✅ Correct"),()=>send("rep",{m:k,a:m.rep.a,b:m.rep.b}),"go")); b.append(r);} report(b,k,s,true); return; }
  if(!ok.includes(s)){ say(L("🛠 จัดทีมในเกมตามผลดราฟต์","🛠 Build your drafted team in the game"),L("เวลาด้านล่างนับเอง ไม่ต้องกดจับเวลา เสร็จแล้วส่งแคปทีมที่เห็นโปเกมอนและไอเทมครบให้กรรมการ","The clock below runs by itself. When done, send the referee a screenshot showing every Pokémon and item.")); const t=el("div","cutime"); t.dataset.end=String(m.draft.at+TEAMTIME); b.append(t); const x=contact(); if(x){const q=para(L("ส่งที่: ","Send to: ")); q.append(x); b.append(q);} }
  else if(ok.length<2) say(L("✅ ทีมของคุณผ่านแล้ว","✅ Your team is approved"),L("รอกรรมการตรวจทีมของ ","Waiting for the check of ")+foe);
  else say(L("⚔ เริ่มแบทเทิลได้!","⚔ Start the battle!"),s==="a"?L("คุณเปิดห้องในเกม: Private Battles → Make a Room แล้วใส่ Room ID ตรงนี้ คู่แข่งจะเห็นเอง","You open the in-game room: Private Battles → Make a Room, then enter the Room ID here. Your opponent will see it."):m.gid?L("เข้าห้องในเกมด้วย Room ID นี้","Join the in-game room with this Room ID"):L("รอ "+foe+" ใส่ Room ID ของห้องในเกม","Waiting for "+foe+" to enter the in-game Room ID"));
  if(ok.length>1){ if(s==="a"){const i=el("input"); i.placeholder="Room ID"; i.maxLength=16; i.value=F.gid||m.gid||""; i.oninput=()=>F.gid=i.value; i.setAttribute("aria-label","Room ID"); r.append(i,btn(m.gid?L("แก้ Room ID","Update"):L("ส่งให้คู่แข่ง","Send"),()=>send("gid",{m:k,id:F.gid||i.value}),m.gid?"":"go")); b.append(r);} else if(m.gid){ r.append(el("span","cutime",m.gid),btn(L("คัดลอก","Copy"),()=>copyText(m.gid))); b.append(r);} report(b,k,s); }
}
const scores=()=>d.info.bo===3?[[2,0],[2,1],[1,2],[0,2]]:[[1,0],[0,1]];
function report(b,k,s,again){ b.append(para(again?L("ถ้าไม่ตรง ส่งผลใหม่ (คุณ : คู่แข่ง)","Not right? Send another score (you : them)"):L("จบแล้วส่งผล (คุณ : คู่แข่ง)","When it's over, send the score (you : them)"))); const r=el("div","curow");
  scores().forEach(([x,y])=>r.append(btn((x>y?"🏆 ":"")+x+" : "+y,()=>send("rep",{m:k,a:s==="a"?x:y,b:s==="a"?y:x})))); b.append(r); }

function bracket(w){
  const n=Math.max(...d.ms.map(m=>m.r))+1, g=el("div","cubr"); g.style.setProperty("--n",n);
  for(let r=0;r<n;r++){const fin=r===n-1, q=el("section","cur"+(fin?" fin":"")); if(fin&&!d.champ) q.append(trophy()); q.append(el("h4","",roundName(r))); d.ms.forEach((m,k)=>{ if(m.r!==r) return;
      const x=el("button","cum"+(seatOf(m)?" me":"")+(sel===k?" sel":"")); x.type="button"; x.onclick=()=>{sel=sel===k?null:k; sfx("tap"); draw(true); if(sel!=null) page.querySelector(".cumatch")?.scrollIntoView({behavior:"smooth",block:"start"});};
      for(const s of ["a","b"]){const p=pl(m[s]), y=el("div","cumr"+(m.w?(m.w===m[s]?" w":" l"):"")); if(p) y.append(face(p.av)); y.append(el("span","",p?p.n:m.bye?"–":L("รอผู้ชนะ","TBD"))); if(m.sa!=null) y.append(el("i","",String(s==="a"?m.sa:m.sb))); x.append(y);}
      x.append(el("div","cums",L("คู่ ","Match ")+(k+1)+" · "+status(m))); q.append(x);}); g.append(q);}
  w.append(g); if(d.phase==="live"&&d.ms.some(m=>m.w&&!m.bye)) clipBtn(w.appendChild(el("div","curow")),true);
}
function match(w,k){
  const m=d.ms[k], b=box(L("คู่ ","Match ")+(k+1)+" · "+roundName(m.r),"cumatch"), r=el("div","curow"); b.append(para(nm(m.a)+"  VS  "+(m.bye?"–":nm(m.b))+"  ·  "+status(m)));
  if(m.draft){ if(m.draft.ko!=null){const q=para("Knock Off: "); q.append(ty(m.draft.ko)); b.append(q);} const t=el("div","cut"); for(const s of ["a","b"]){ const D=m.draft[s.toUpperCase()], p=pl(m[s]), x=el("div","cus"), h=el("h4"); if(p) h.append(face(p.av)); h.append(el("span","",nm(m[s]))); if((m.ok||"").includes(s)) h.append(document.createTextNode("✅")); x.append(h);
      if(D.mono!=null) x.append(para(L("🏟 หัวหน้ายิม: ทั้งทีมต้องมีธาตุ","🏟 Gym Leader: every Pokémon must be ")+tn(D.mono)));
      D.t.forEach((y,i)=>{const l=el("div","cusl"); l.append(el("em","",String(i+1)),ty(y)); if(D.ko[i]) l.append(el("strong","",L("ห้ามถือไอเทม","No item"))); else if(D.it[i]) l.append(el("u","",L("ต้องถือ ","Must hold ")+D.it[i])); x.append(l);});
      if(d.ref&&!m.w) x.append(btn((m.ok||"").includes(s)?L("✅ ผ่านแล้ว (แตะเพื่อยกเลิก)","✅ Approved (tap to undo)"):L("✅ ทีมนี้ผ่าน","✅ Approve team"),()=>send("ok",{m:k,s,on:!(m.ok||"").includes(s)}),(m.ok||"").includes(s)?"on":"go")); t.append(x);} b.append(t); }
  else if(m.room&&m.room.in.length===2&&!seatOf(m)) r.append(btn(L("👀 ดูดราฟต์สด","👀 Watch the draft"),()=>window.open("/?room="+m.room.c,"_blank","noopener")));
  if(m.draft&&m.w){ if(d.ref||![m.a,m.b].some(x=>pl(x)&&pl(x).clip==="no")) r.append(btn(L("🎬 บันทึกคลิปแมตช์","🎬 Save a match clip"),()=>matchClip(k),"go")); else b.append(para(L("🎬 คู่นี้ให้ผู้ดูแลเป็นคนอัดคลิป เพราะมีผู้เล่นขอซ่อนตัว","🎬 Only the organiser can record this match: a player asked to be hidden"))); }
  if(d.ref&&m.a&&m.b){ b.append(para(L("กรรมการใส่ผล ("+nm(m.a)+" : "+nm(m.b)+")","Referee: set the score ("+nm(m.a)+" : "+nm(m.b)+")"))); const q=el("div","curow");
    scores().forEach(([x,y])=>q.append(btn(x+" : "+y,()=>send("set",{m:k,a:x,b:y}),m.w&&m.sa===x&&m.sb===y||!m.w&&m.rep&&m.rep.a===x&&m.rep.b===y?"on":""))); if(m.w) q.append(btn(L("↶ ล้างผล","↶ Clear score"),()=>send("unset",{m:k}))); else if(m.draft||m.room) q.append(btn(L("🔄 ให้ดราฟต์ใหม่","🔄 Redraft"),()=>confirm(L("ล้างดราฟต์ของคู่นี้แล้วเริ่มใหม่?","Clear this draft and start over?"))&&send("redraft",{m:k}))); b.append(q); }
  { const spare=d.ref&&m.r===0&&!m.w&&!m.draft?d.ps.filter(p=>!d.ms.some(x=>x.a===p.id||x.b===p.id)):[];
    if(spare.length&&m.a&&m.b){ b.append(para(L("มีคนไม่มา? ให้คนนอกสายลงแทน","Someone missing? Put a reserve in"))); const q=el("div","curow"); for(const s of ["a","b"]) spare.slice(0,3).forEach(p=>q.append(btn(nm(m[s])+" → "+p.n,()=>confirm(L("ให้ "+p.n+" ลงแทน "+nm(m[s])+"?","Replace "+nm(m[s])+" with "+p.n+"?"))&&send("sub",{m:k,s,p:p.id})))); b.append(q); } }
  if(r.childNodes.length) b.append(r); w.append(b);
}
const ty=t=>{const s=el("span","cuty",tn(t)); s.style.background=TYPES[t][2]; s.style.color=TYPES[t][3]?"#fff":"#1f2638"; return s;};
function players(w){
  const b=box(L("ผู้เล่น ","Players ")+d.ps.length+"/"+d.info.cap), u=el("ul","cupl");
  d.ps.forEach((p,i)=>{const li=el("li"), n=el("b","",p.n+(p.id===d.me?L(" (คุณ)"," (you)"):"")); n.append(el("small","",(i>=d.info.cap&&d.phase==="signup"?L("สำรอง · ","Reserve · "):"")+(p.here?L("✅ มาแล้ว","✅ Here"):L("ยังไม่เช็กชื่อ","Not checked in")))); li.append(face(p.av),n);
    if(d.ref&&d.phase==="signup") li.append(btn(p.here?"✓":L("มาแล้ว","Here"),()=>send("here",{p:p.id,on:!p.here}),p.here?"on":""),btn("✕",()=>confirm(L("เอา "+p.n+" ออกจากงาน?","Remove "+p.n+"?"))&&send("kick",{p:p.id}))); u.append(li);});
  if(!d.ps.length) b.append(para(L("ยังไม่มีผู้สมัคร ส่งลิงก์งานให้เพื่อนได้เลย","No players yet. Send the event link to your friends."))); b.append(u); w.append(b);
}
function refTools(w){
  const b=box(L("📋 เครื่องมือผู้จัด","📋 Organiser tools"),"cutools"), r=el("div","curow"), here=d.ps.filter(p=>p.here).length;
  if(d.phase==="signup") r.append(btn(L("🎲 จับสลากและเริ่มแข่ง ("+here+" คน)","🎲 Draw and start ("+here+")"),()=>{ if(here<Math.min(d.info.cap,d.ps.length)&&!confirm(L("เริ่มด้วยคนที่เช็กชื่อแล้ว "+here+" คน? คนที่ยังไม่มาจะไม่ได้ลงแข่ง","Start with the "+here+" checked-in players? The others won't play."))) return; send("start").then(j=>{if(j){sfx("vs"); sel=null; draw(true); page.scrollTop=0;}}); },"go"));
  r.append(btn(L("🔑 คัดลอกลิงก์กรรมการ","🔑 Copy referee link"),()=>{if(confirm(L("ใครมีลิงก์นี้จะตัดสินผลและแก้งานได้ ส่งให้กรรมการเท่านั้น","Anyone with this link can set results and edit the event. Send it to referees only."))) quiet(location.origin+"/?cup="+c+"#ref="+mine().ref);}),btn(tool?L("ปิดการแก้ไข","Close editing"):L("✏ แก้ข้อมูลงาน","✏ Edit details"),()=>{tool=!tool; if(tool) Object.assign(E,d.info); draw(true);}));
  if(d.phase!=="signup") r.append(btn(L("🔄 ล้างสายและเปิดรับสมัครใหม่","🔄 Clear bracket, reopen sign-ups"),()=>confirm(L("ล้างสายและผลทั้งหมด? ผู้สมัครยังอยู่ครบ","Clear the bracket and every result? Players stay."))&&send("restart").then(()=>{sel=null; draw(true);})));
  r.append(btn(L("🗑 ลบงาน","🗑 Delete event"),async()=>{if(confirm(L("ลบงานนี้ถาวร? กู้คืนไม่ได้","Delete this event for good?"))){busy=true; try{await call("POST",{op:"del",c,ref:mine().ref}); delete me[c]; saveMe(); c=null; d=null; url(); toast(L("ลบงานแล้ว","Event deleted"));}catch(e){toast(errText(e));} busy=false; draw(true);}})); b.append(r);
  { const q=el("div","curow"), i=el("input"); i.maxLength=160; i.value=F.note!=null?F.note:d.note?d.note.t:""; i.placeholder=L("ประกาศถึงทุกคน เช่น เลื่อนเริ่ม 10 นาที","Tell everyone, e.g. starting 10 minutes late"); i.setAttribute("aria-label",i.placeholder); i.oninput=()=>F.note=i.value;
    q.append(i,btn(L("📢 ประกาศ","📢 Announce"),()=>send("note",{text:i.value}).then(j=>{if(j){F.note=null; toast(i.value.trim()?L("ขึ้นประกาศแล้ว","Announcement posted"):L("ลบประกาศแล้ว","Announcement removed")); draw(true);}}))); b.append(q); }
  if(tool) b.append(form(E,d.phase==="signup"),btn(L("บันทึก","Save"),()=>send("info",{...E}).then(j=>{if(j){tool=false; draw(true);}}),"go")); w.append(b);
}
const E={};
async function quiet(t){try{await navigator.clipboard.writeText(t); toast(L("คัดลอกแล้ว","Copied"));}catch(e){prompt(L("คัดลอกข้อความนี้","Copy this"),t);}}
function ruleText(){
  const R=LANG==="en"?["One draft per match. Use that team for every game of the match; draft again next round.","The result on the site after command 2 is final. One slot is one Pokémon with that type (Mega types don't count).","“No item” slots hold nothing, not even a Mega Stone. “Must hold” slots hold that item; if you don't have it, or the game won't allow a second one, hold nothing.","No Pokémon of that type? Leave the slot empty. If that leaves too few to battle, ask the referee for one redraft.","You have 10 minutes to build, then 5 to send the screenshot. No changes to Pokémon, items or moves after approval; you may bring different ones each game.",
      "10 minutes late: lose game 1. 20 minutes late: lose the match.","Illegal team found before battle: fix it in 5 minutes. Found later: lose that game.","Disconnected before anyone faints: replay the game. After that, the side that dropped loses it.","Insults, threats or cheating: out of the event. The referee's decision is final."]
    :["ดราฟต์คู่ละ 1 ครั้ง ใช้ทีมนั้นทุกเกมของคู่ เข้ารอบใหม่ต้องดราฟต์ใหม่","ผลบนเว็บหลังจบคำสั่งที่ 2 เป็นผลสุดท้าย 1 ช่องคือโปเกมอน 1 ตัวที่มีธาตุนั้น ไม่นับธาตุของร่าง Mega","ช่อง “ห้ามถือไอเทม” ห้ามถือทุกชนิด รวมถึง Mega Stone ช่อง “ต้องถือ” ต้องถือไอเทมนั้น ถ้าไม่มีหรือซ้ำจนเกมไม่ให้ใช้ ให้ไม่ถืออะไรเลย","ไม่มีโปเกมอนธาตุนั้นให้เว้นช่องว่าง ถ้าเหลือไม่พอลงแข่ง ขอกรรมการดราฟต์ใหม่ได้ 1 ครั้ง","จัดทีม 10 นาที แล้วส่งแคปภายใน 5 นาที หลังกรรมการให้ผ่าน ห้ามเปลี่ยนโปเกมอน ไอเทม และท่า แต่เลือกตัวลงสนามใหม่ได้ทุกเกม",
      "สายเกิน 10 นาที แพ้เกมแรก สายเกิน 20 นาที แพ้คู่นั้น","ทีมผิดกติกา พบก่อนแบทเทิลให้แก้ใน 5 นาที พบทีหลังแพ้เกมนั้น","เน็ตหลุดก่อนมีตัวล้มให้แข่งเกมนั้นใหม่ หลังจากนั้นฝ่ายที่หลุดแพ้เกมนั้น","ด่า คุกคาม หรือโกง ตัดสิทธิ์ทั้งงาน คำตัดสินของกรรมการถือเป็นที่สุด"];
  const u=el("ol","curul"); R.forEach(x=>u.append(el("li","",x))); return u;
}
function clock(){ [...page.querySelectorAll(".cutime[data-end]"),...bar.querySelectorAll(".cutime")].forEach(t=>{const s=Math.ceil((+t.dataset.end-Date.now()-(bar.contains(t)?0:off))/1000); t.textContent=s>0?Math.floor(s/60)+":"+String(s%60).padStart(2,"0"):L("หมดเวลาจัดทีม","TIME UP"); t.classList.toggle("over",s<=0);}); }
setInterval(()=>{if(!page.hidden||!bar.hidden) clock();},1000);
// A sound and a line of text when something changes for this person.
function notice(){
  let s="", t=""; const k=d.me?myMatch():-1;
  if(k>=0){const m=d.ms[k], q=seatOf(m); s=[k,m.a&&m.b?1:0,m.draft?1:0,(m.ok||"").length,q==="b"&&m.gid?1:0,m.rep&&m.rep.by!==q?1:0,!m.draft&&m.room&&m.room.in.includes(q==="a"?"b":"a")?1:0].join();
    t=m.rep&&m.rep.by!==q?L("คู่แข่งส่งผลมาแล้ว กดยืนยันได้เลย","Your opponent sent the score"):(m.ok||"").length>1?(q==="b"&&m.gid?L("ได้ Room ID แล้ว!","The Room ID is in!"):L("ทีมผ่านครบแล้ว เริ่มแบทเทิลได้!","Both teams approved. Battle!")):!m.draft&&m.a&&m.b?L("ถึงตาคุณแล้ว! เข้าห้องดราฟต์","Your match is ready. Enter the draft room!"):"";}
  if(d.phase==="done") s="done";
  const was=sig; sig=c+":"+s; if(was&&was.startsWith(c+":")&&was!==sig&&!page.hidden){ if(d.phase==="done"){sfx("win"); if(!still()) confetti(["#f6c61c","#fff","#d92b34","#2c68d6"],120);} else if(t){toast(t); } }
}
async function open(code){
  c=code||c; page.hidden=false; document.body.classList.add("cupon"); err=""; d=null; v=""; sel=null; auto=""; tool=false; sig=""; last=Date.now(); url(); draw(true); page.scrollTop=0; if(c) await poll(); if(d&&!d.ref&&!me.seen&&d.phase!=="done"){howto=true; draw(true);}
}
function close(){ clearTimeout(timer); page.hidden=true; document.body.classList.remove("cupon"); c=null; d=null; url(); sfx("close"); }

/* ---------- the draft: the normal Link Battle engine, with the cup's seats and rules ---------- */
let M=null; try{M=JSON.parse(sessionStorage.getItem(MKEY)||"null")}catch(e){}
function tip(){ return new Promise(res=>{ const v=el("div"), b=el("div","box"); v.id="cupTip"; v.setAttribute("role","dialog"); v.setAttribute("aria-modal","true"); b.append(el("h2","",L("🎴 ในห้องดราฟต์กดอะไรบ้าง","🎴 What to press in the draft room"))); const o=el("ol");
  (LANG==="en"?["Guess your Future Sight type, and ban a type if you like","Press the big button at the bottom to draw both teams","Command 1: pick a slot to Protect, a card and its target, then confirm","Command 2: the same again","“Draft complete!” appears: press “Back to the event”"]
    :["ทายธาตุ Future Sight ของคุณ (จะแบนธาตุอีกฝ่ายด้วยก็ได้)","กดปุ่มใหญ่ด้านล่างเพื่อสุ่มทีม","คำสั่งที่ 1: เลือกช่องที่จะป้องกัน เลือกการ์ด เลือกเป้าหมาย แล้วยืนยัน","คำสั่งที่ 2: ทำเหมือนเดิมอีกครั้ง","ขึ้นว่า “ดราฟต์จบแล้ว” ให้กด “กลับหน้างาน”"]).forEach(x=>o.append(el("li","",x)));
  const go=el("button","btn",L("เข้าใจแล้ว เข้าห้องเลย","Got it, enter")); go.type="button"; go.onclick=()=>{v.remove(); me.tip=1; saveMe(); res();}; b.append(o,go); v.append(b); document.body.append(v); go.focus(); }); }
async function enter(k){
  if(!me.tip) await tip();
  const j=await send("room",{m:k}); if(!j||!j.room) return; const m=d.ms[k], A=pl(m.a), B=pl(m.b);
  M={c,k,role:j.room.role,room:j.room.c,A:{n:A.n,av:A.av},B:{n:B.n,av:B.av}}; try{sessionStorage.setItem(MKEY,JSON.stringify(M))}catch(e){}
  clearTimeout(timer); page.hidden=true; document.body.classList.remove("cupon"); await sit(j.room);
}
async function sit(r){
  // The match runs in the main mode with fixed settings; this device's own game is set aside and comes back afterwards.
  try{if(!localStorage.getItem(STASH)) localStorage.setItem(STASH,JSON.stringify(H))}catch(e){}
  if(NET.on) return;
  if(H.solo) setSolo(false); setMode("cursed"); H.hard=false; H.hex=false; H.series="bo1"; H.score={A:0,B:0}; H.koth=null; H.guide=true; $("series").value="bo1"; TEAM_MS=TEAMTIME; $("tmin").value="10";
  stopTimer(); U=null; S=fresh(0); P.forEach(p=>{$("log"+p).textContent=""; say(p,""); $("bet"+p).value="";}); H.av={A:M.A.av,B:M.B.av}; BAN.A=BAN.B=null; HEX={A:null,B:null};
  play(); await netJoin(r.c,{code:r.c,role:r.role,tok:r.tok});
  if(!NET.on){leave(); return;}
  $("nameA").value=M.A.n; $("nameB").value=M.B.n; renderAv(); render();
  if(r.role==="guest") netAct({t:"hello"}); else netDirty();
  toast(L("ห้องดราฟต์ของคู่คุณ · พบ ","Your draft room · vs ")+(r.role==="host"?M.B.n:M.A.n));
}
let patched=false, posted=false;
function play(){
  document.body.classList.add("cupm"); if(patched) return; patched=true;
  const guard=(n,t)=>{const f=window[n]; window[n]=function(...a){ if(t(...a)) return; return f.apply(this,a); };};
  const over=()=>{ if(S.phase!=="done") return false; toast(L("ดราฟต์จบแล้ว ถ้าต้องดราฟต์ใหม่ให้ขอกรรมการ","The draft is over. Ask the referee for a redraft.")); return true; };
  const never=()=>{toast(L("ในงานแข่งใช้ปุ่มนี้ไม่ได้","Not available in a tournament match")); return true;};
  ["roll","openFS"].forEach(n=>guard(n,over)); ["undo","openModes","askReset","surrender"].forEach(n=>guard(n,never));
  guard("openLobby",()=>{toast(L("⏳ รอคู่แข่งเข้าห้องจากหน้างาน","⏳ Waiting for your opponent to enter from the event page")); return true;});
  // Keep what the clip needs: the teams as drawn, then both cards and both teams after each command.
  const rv=window.showReveal; window.showReveal=function(n,ord,show,out,done){ if(NET.role==="host"){ const x=p=>({c:show[p]&&show[p].card||"pass",r:out.res&&out.res[p]||""}); (S.cupLog=S.cupLog||[]).push({A:x("A"),B:x("B"),tA:S.team.A.slice(),tB:S.team.B.slice()}); } return rv.apply(this,arguments); };
  const rd=window.render; window.render=function(){ const r=rd.apply(this,arguments); try{watch()}catch(e){console.error(e)} return r; };
}
function watch(){
  if(!NET.on||!M) return;
  if(NET.role==="host"&&S.phase==="cmd"&&S.cmdN===1&&!S.cup0) S.cup0={A:S.team.A.slice(),B:S.team.B.slice()};
  const done=S.phase==="done"&&P.every(p=>S.mono[p]!=null||monoType(p)==null);
  document.body.classList.toggle("cupdone",done); if(!done){bar.hidden=true; return;}
  if(NET.role==="host"&&!posted) post();
  if(bar.hidden){ if(!M.end){M.end=Date.now()+TEAMTIME; try{sessionStorage.setItem(MKEY,JSON.stringify(M))}catch(e){}}
    const left=el("span","cutime"); left.dataset.end=String(M.end); bar.replaceChildren(el("span","",L("🎴 ดราฟต์จบแล้ว! เวลาจัดทีมนับเองแล้ว เหลือ","🎴 Draft complete! Build time is already running:")),left,btn(L("🏆 กลับหน้างาน","🏆 Back to the event"),back)); bar.hidden=false; clock(); }
}
function result(){ const s=p=>({t:S.team[p].slice(),ko:S.team[p].map((_,i)=>S.mono[p]!=null?!!(S.gko&&S.gko[p]||[]).includes(i):!!koAt(p,i)),it:S.team[p].map((_,i)=>itemAt(p,i)||null),mono:S.mono[p]});
  return {ko:S.curse,A:s("A"),B:s("B"),first:S.cup0||null,cmds:S.cupLog||[]}; }
async function post(){
  posted=true; const k=me[M.c]; const body={op:"draft",c:M.c,tok:k&&k.tok,m:M.k,d:result()};
  for(let i=0;i<4;i++){ try{await call("POST",body); return true;}catch(e){ if(e.status&&e.status<500&&e.status!==429){console.error(e); if(e.status!==409) toast(errText(e)); return false;} await new Promise(r=>setTimeout(r,1500*(i+1))); } }
  posted=false; toast(L("ส่งผลดราฟต์ไม่สำเร็จ เช็กอินเทอร์เน็ต แล้วกดกลับหน้างานอีกครั้ง","Couldn't send the draft. Check your connection and try again.")); return false;
}
async function back(){
  if(NET.role==="host"){ if(!posted&&!await post()) return; await new Promise(r=>setTimeout(r,350)); await hostPush(); }   // the guest sees the final teams before the host goes
  leave();
}
function leave(){ const x=M?M.c:c; try{sessionStorage.removeItem("choiceNet"); sessionStorage.removeItem(MKEY); const s=localStorage.getItem(STASH); if(s){localStorage.setItem("choiceCD",s); localStorage.removeItem(STASH);}}catch(e){} window.__ovmode=true; location.href="/?cup="+(x||""); }

/* ---------- clips: a 9:16 canvas animation, recorded on this device with music ---------- */
const W=1080, HH=1920, ease=k=>1-Math.pow(1-Math.min(1,Math.max(0,k)),3), pop=k=>k<=0?0:k<1?ease(k)*(1+.35*Math.sin(k*Math.PI)):1;
const font=(w,s,f="Mitr")=>w+" "+s+'px "'+f+'","IBM Plex Sans Thai",Tahoma,sans-serif';
const T=(x,s,cx,cy,size,col,w=700,al="center",max=W-120,f)=>{x.font=font(w,size,f); x.textAlign=al; x.textBaseline="middle"; x.fillStyle=col; x.fillText(s,cx,cy,max);};
// Text width that leaves room for a face beside it.
const PXF="Press Start 2P";
function bg(x,t){ const g=x.createLinearGradient(0,0,W,HH); g.addColorStop(0,"#3a1030"); g.addColorStop(.45,"#141a3a"); g.addColorStop(1,"#0a0d1f"); x.fillStyle=g; x.fillRect(0,0,W,HH);
  x.save(); x.globalAlpha=.08; x.fillStyle="#fff"; for(let y=0;y<HH;y+=48) for(let q=(y/48)%2?24:0;q<W;q+=48) x.fillRect(q,y,4,4); x.restore();
  x.save(); x.translate(W/2,HH*.46); x.rotate(t*.08); x.globalAlpha=.05; x.fillStyle="#ffdb81"; for(let i=0;i<12;i++){x.rotate(Math.PI/6); x.beginPath(); x.moveTo(0,0); x.lineTo(-120,-1500); x.lineTo(120,-1500); x.fill();} x.restore(); }
const pill=(x,s,cx,cy,size,fill,ink,pad=34)=>{x.font=font(700,size); const w=Math.min(W-120,x.measureText(s).width+pad*2); x.fillStyle=fill; rr(x,cx-w/2,cy-size*.85,w,size*1.7,size*.8); x.fill(); T(x,s,cx,cy+size*.06,size,ink,700,"center",w-pad);};
const hidden=id=>{const p=pl(id); return !p||p.clip!=="yes";};
// A name, or a mosaic in its place when the player asked for it: nothing of the real name is drawn.
function name(x,id,cx,cy,size,col,al="center",max=460){
  if(!hidden(id)){T(x,nm(id),cx,cy,size,col,700,al,max); return;}
  const n=9, s=size*.36, w=n*s, x0=al==="center"?cx-w/2:al==="right"?cx-w:cx, h=String(id).charCodeAt(1)||7;
  for(let i=0;i<n;i++) for(let j=0;j<3;j++){const g=110+((i*37+j*61+h*17)%9)*13; x.fillStyle="rgb("+g+","+g+","+(g+18)+")"; x.fillRect(x0+i*s,cy-1.5*s+j*s,s+.6,s+.6);}
}
function portrait(x,img,cx,cy,r,ring,gray){ x.save(); x.beginPath(); x.arc(cx,cy,r,0,7); x.fillStyle="#dfe5f7"; x.fill(); x.clip(); if(img){if(gray) x.globalAlpha=.35; x.drawImage(img,cx-r,cy-r,2*r,2*r);} x.restore(); x.lineWidth=Math.max(5,r*.07); x.strokeStyle=ring; x.beginPath(); x.arc(cx,cy,r,0,7); x.stroke(); }
function endCard(x,t){ const k=ease(t/.5); x.save(); x.globalAlpha=k; bg(x,t); T(x,"CHOICE:",W/2,720,130,"#f04a52",400,"center",W-120,PXF); T(x,"CURSED DRAFT",W/2,890,66,"#ffdb81",400,"center",W-120,PXF); T(x,L("ฉันไม่ได้เลือกนาย!","I didn't choose you!"),W/2,1000,58,"#fff"); pill(x,"choice-cursed-draft.vercel.app",W/2,1180,44,"#ffdb81","#1f2638");
  T(x,L("งานแฟนเมด ไม่เกี่ยวข้องกับ Nintendo, The Pokémon Company, Game Freak","Fan-made. Not affiliated with Nintendo, The Pokémon Company or Game Freak"),W/2,HH-190,27,"#aab4d6",500,"center",W-90); x.restore(); }
async function art(ids,types){ await document.fonts?.ready; try{await Promise.all([document.fonts.load("700 40px Mitr","กA"),document.fonts.load('400 40px "Press Start 2P"',"A")]);}catch(e){} const o={av:{},b:{}}; await Promise.all([...ids.map(async i=>{const p=pl(i); if(p) o.av[i]=p.clip==="no"?await svgImg('<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#39426b"/><circle cx="50" cy="40" r="17" fill="#8792c0"/><path d="M16 100c2-26 16-37 34-37s32 11 34 37z" fill="#8792c0"/></svg>'):await portraitImg(p.av);}),...types.map(async t=>{o.b[t]=await svgImg(badgeSVG(t));})]); return o; }

function tile(x,t,X,Y,w,h,img,o={}){ // o: k = pop-in 0..1, spin, ko, item, flash
  const k=o.k==null?1:pop(o.k); if(k<=0) return; x.save(); x.translate(X+w/2,Y+h/2); x.scale(k,k); x.translate(-w/2,-h/2);
  const c=TYPES[t][2]; x.fillStyle=c; rr(x,0,0,w,h,22); x.fill(); const g=x.createLinearGradient(0,0,0,h); g.addColorStop(0,"rgba(255,255,255,.18)"); g.addColorStop(1,"rgba(0,0,0,.38)"); x.fillStyle=g; rr(x,0,0,w,h,22); x.fill(); x.lineWidth=6; x.strokeStyle=o.spin?"#3b4673":"#ffdb81"; rr(x,3,3,w-6,h-6,20); x.stroke();
  if(o.spin) T(x,"?",w/2,h/2,h*.42,"#ffdb81",400,"center",w,PXF); else { const b=img.b[t], s=h*.56; if(b) x.drawImage(b,w/2-s/2,h*.07,s,s); T(x,tn(t),w/2,h*.8,h*.24,"#fff",700,"center",w-16); }
  if(o.flash>0){x.globalAlpha=o.flash; x.fillStyle="#fff"; rr(x,0,0,w,h,22); x.fill(); x.globalAlpha=1;}
  if(o.ko) {x.fillStyle="#e0343c"; rr(x,w-116,-14,130,46,12); x.fill(); T(x,"KO",w-51,10,26,"#fff",400,"center",120,PXF);}
  if(o.item){x.fillStyle="#fff"; rr(x,8,-16,w-16,44,12); x.fill(); T(x,o.item,w/2,7,25,"#1d4fa8",700,"center",w-34);}
  x.restore(); }
function sides(x,m,img,t,teams,f){ // two teams, 3 x 2 tiles each
  ["a","b"].forEach((s,i)=>{ const Y=i?1190:400, w=310,h=200,gx=22,gy=24,X=(W-3*w-2*gx)/2, id=m[s]; portrait(x,img.av[id],X+44,Y-62,44,i?"#7cc8ff":"#ff8a94"); name(x,id,X+106,Y-60,50,"#fff","left",W-X*2-120);
    teams[s].forEach((q,j)=>tile(x,q,X+(j%3)*(w+gx),Y+Math.floor(j/3)*(h+gy),w,h,img,f(s,j,q))); }); }
const OUTC={hit:["สำเร็จ","HIT"],self:["สำเร็จ","OK"],mirror:["สะท้อน!","REFLECT!"],reflect:["โดนสะท้อน!","BOUNCED!"],fail:["พลาด","FAILED"],miss:["พลาด","MISSED"]};
async function matchClip(k){
  const m=d.ms[k], D=m.draft, ab=o=>({a:o.A,b:o.B}), fin={a:D.A.t,b:D.B.t}, first=D.first?ab(D.first):fin, cm=D.cmds.filter(q=>q.tA&&q.tB), info=d.info, rn=roundName(m.r);
  const ts=[...new Set([...fin.a,...fin.b,...first.a,...first.b,...cm.flatMap(q=>[...q.tA,...q.tB]),...(D.ko!=null?[D.ko]:[])])];
  const t1=3.6, t2=t1+5.4, CL=4.6, t3=t2+cm.length*CL, t4=t3+6, t5=t4+5, end=t5+3.2;
  await record({name:"CHOICE-match-"+(k+1),dur:end,again:()=>matchClip(k),prep:()=>art([m.a,m.b],ts),
    music:[["ranked",0,.6,t4-.4,.5],["win",t4,.85,end-1,1]],hits:[[t1,"catch"],...cm.map((_,i)=>[t2+i*CL+.6,"card"]),[t3+.8,"seal"]],
    draw(x,t,img){
      bg(x,t);
      if(t>=t5){endCard(x,t-t5); return;}
      if(t<t1){ // who plays
        const a=ease(t/.7), z=pop((t-.7)/.4); T(x,info.name,W/2,300,72,"#fff"); pill(x,rn,W/2,410,46,"#ffdb81","#1f2638");
        portrait(x,img.av[m.a],W/2-240-(1-a)*700,800,215,"#ff8a94"); portrait(x,img.av[m.b],W/2+240+(1-a)*700,1150,215,"#7cc8ff");
        name(x,m.a,W/2+40-(1-a)*900,800,76,"#fff","left",440); name(x,m.b,W/2-20+(1-a)*900,1150,76,"#fff","right",440);
        x.save(); x.translate(W/2,975); x.scale(z,z); T(x,"VS",0,0,130,"#ffdb81",400,"center",500,PXF); x.restore(); T(x,L("สุ่มทีม สาปกัน แล้วไปแบทเทิลจริง","Draw, curse, then battle for real"),W/2,1530,50,"#c9d3f2",500); return; }
      T(x,info.name+"  ·  "+rn,W/2,160,44,"#c9d3f2",500);
      if(t<t2){ const u=t-t1; T(x,L("สุ่มทีม","THE DRAW"),W/2,240,70,"#ffdb81"); sides(x,m,img,t,first,(s,j,q)=>{const at=.5+j*.55+(s==="b"?.27:0), on=u>=at; return on?{k:.6+(u-at)/.7,flash:1-(u-at)/.35}:{spin:true,k:1};}); return; }
      if(t<t3){ const i=Math.min(cm.length-1,Math.floor((t-t2)/CL)), u=t-t2-i*CL, q=cm[i], pre=i?{a:cm[i-1].tA,b:cm[i-1].tB}:first, post={a:q.tA,b:q.tB}, flip=u>=2.3;
        T(x,L("คำสั่งที่ ","COMMAND ")+(i+1),W/2,240,70,"#ffdb81"); sides(x,m,img,t,flip?post:pre,(s,j)=>({flash:flip&&pre[s][j]!==post[s][j]?1-(u-2.3)/.6:0,k:flip&&pre[s][j]!==post[s][j]?.55+(u-2.3)/.6:1}));
        if(u<2.5){ const a=Math.min(ease(u/.3),1-ease((u-2.2)/.3)); x.save(); x.globalAlpha=Math.max(0,a)*.72; x.fillStyle="#070a18"; x.fillRect(0,0,W,HH); x.restore();
          ["a","b"].forEach((s,z)=>{ const y=q[s.toUpperCase()], Y=z?1290:730, e=pop((u-.25-z*.25)/.4), ou=OUTC[y.r]; if(e<=0||a<=0) return; x.save(); x.globalAlpha=Math.min(1,a); x.translate(W/2,Y); x.scale(e,e); x.rotate(z?.03:-.03); x.fillStyle="#fffdf2"; rr(x,-400,-190,800,380,40); x.fill(); x.lineWidth=12; x.strokeStyle=z?"#2c68d6":"#d92b34"; rr(x,-400,-190,800,380,40); x.stroke();
            x.font="150px sans-serif"; x.textAlign="center"; x.textBaseline="middle"; x.fillStyle="#1f2638"; x.fillText(CICON[y.c]||"🎴",-270,10); name(x,m[s],-160,-110,44,"#5a6381","left",520); T(x,cardName(y.c),-160,-5,78,"#1f2638",700,"left",530); if(ou&&y.c!=="pass"&&u>1.1){const bad=/fail|miss|reflect/.test(y.r); x.font=font(700,44); const w=x.measureText(L(...ou)).width+50; x.fillStyle=bad?"#8a91a8":"#2f9d58"; rr(x,-160,60,w,74,20); x.fill(); T(x,L(...ou),-160+w/2,99,44,"#fff");} x.restore(); }); }
        return; }
      if(t<t4){ const u=t-t3; T(x,L("ทีมสุดท้าย","FINAL TEAMS"),W/2,240,70,"#ffdb81"); sides(x,m,img,t,fin,(s,j)=>{const q=D[s.toUpperCase()]; return {ko:u>.9&&q.ko[j],item:u>1.4&&!q.ko[j]?q.it[j]:null};});
        if(D.ko!=null&&u>.6){const z=pop((u-.6)/.4); x.save(); x.translate(W/2,1755); x.scale(z,z); x.fillStyle="#0b0f1c"; rr(x,-430,-62,860,124,26); x.fill(); x.lineWidth=6; x.strokeStyle=TYPES[D.ko][2]; rr(x,-430,-62,860,124,26); x.stroke(); if(img.b[D.ko]) x.drawImage(img.b[D.ko],-405,-45,90,90); T(x,"Knock Off: "+tn(D.ko)+L(" ห้ามถือไอเทม"," can't hold items"),45,4,46,"#fff",700,"center",660); x.restore();} return; }
      const u=t-t4, a=m.w===m.a, L0=a?m.b:m.a; T(x,L("ผู้ชนะ","WINNER"),W/2,360,96,"#ffdb81"); const z=pop(u/.5); x.save(); x.translate(W/2,760); x.scale(z,z); portrait(x,img.av[m.w],0,0,280,"#ffdb81"); x.restore(); name(x,m.w,W/2,1130,100,"#fff","center",W-140);
      x.save(); x.globalAlpha=ease((u-.6)/.4); T(x,(a?m.sa:m.sb)+" : "+(a?m.sb:m.sa),W/2,1310,150,"#ffdb81",400,"center",W-200,PXF); T(x,L("ชนะ","beat"),W/2-10,1450,44,"#c9d3f2",500,"right"); name(x,L0,W/2+10,1450,48,"#c9d3f2","left",420); T(x,m.r===Math.max(...d.ms.map(q=>q.r))?L("คว้าแชมป์ ","Champion of ")+info.name:L("ผ่านเข้า","Through to the ")+roundName(m.r+1),W/2,1560,56,"#fff"); x.restore(); bits(x,u);
    }});
}
function bits(x,u){ for(let i=0;i<70;i++){const s=Math.sin(i*12.9898)*43758.5453, r=s-Math.floor(s), q=Math.sin(i*78.233)*12543.123, r2=q-Math.floor(q), y=-80+(u*(420+r*380)+r2*900)%2100-r2*300; if(u<.1) return; x.save(); x.translate(r*W+Math.sin(u*3+i)*30,y); x.rotate(u*4+i); x.fillStyle=["#f6c61c","#fff","#d92b34","#2c68d6","#35b565"][i%5]; x.fillRect(-9,-14,18,28); x.restore();} }
async function cupClip(){
  const n=Math.max(...d.ms.map(m=>m.r))+1, rs=[...Array(n).keys()], real=d.ms.filter(m=>!m.bye), t0=3.4, RL=r=>1.2+d.ms.filter(m=>m.r===r&&!m.bye).length*1.05+1; const at=[]; let q=t0; rs.forEach(r=>{at.push(q); if(real.some(m=>m.r===r&&m.w)) q+=RL(r);}); const shown=rs.filter(r=>real.some(m=>m.r===r&&m.w)), tc=q, te=d.champ?tc+5.5:tc, end=te+3.2, ids=[...new Set(d.ms.flatMap(m=>[m.a,m.b]).filter(Boolean))];
  await record({name:"CHOICE-cup-"+c,dur:end,again:cupClip,prep:()=>art(ids,[]),music:[["lobby",0,.6,tc-.3,.5],["win",tc,.85,end-1,1]],hits:shown.flatMap(r=>real.filter(m=>m.r===r&&m.w).map((_,i)=>[at[r]+1.2+i*1.05,"select"])),
    draw(x,t,img){ bg(x,t); if(t>=te){endCard(x,t-te); return;}
      if(t<t0){ T(x,"CHOICE CUP",W/2,330,84,"#f04a52",400,"center",W-140,PXF); T(x,d.info.name,W/2,480,82,"#fff"); if(d.info.when) T(x,d.info.when,W/2,590,46,"#c9d3f2",500); ids.forEach((id,i)=>{const col=ids.length>4?4:2, cx=W/2+((i%col)-(col-1)/2)*240, cy=(ids.length>4?880:920)+Math.floor(i/col)*260, z=pop((t-.5-i*.14)/.35); x.save(); x.translate(cx,cy); x.scale(z,z); portrait(x,img.av[id],0,0,104,"#ffdb81"); x.restore();}); T(x,ids.length+L(" คน · แชมป์คนเดียว"," players · one champion"),W/2,1450,66,"#ffdb81"); return; }
      if(t<tc){ const r=shown.filter(i=>t>=at[i]).pop(), u=t-at[r], ms=real.filter(m=>m.r===r&&m.w); T(x,d.info.name,W/2,180,46,"#c9d3f2",500); T(x,roundName(r),W/2,290,96,"#ffdb81"); const h=ms.length>2?340:ms.length>1?460:560, Y0=(HH-h*ms.length)/2+110;
        ms.forEach((m,i)=>{ const e=ease((u-.2-i*.18)/.4), won=u>=1.2+i*1.05, Y=Y0+i*h, H1=h-50; x.save(); x.globalAlpha=e; x.translate((1-e)*(i%2?500:-500),0); x.fillStyle="#1d2448"; rr(x,70,Y,W-140,H1,34); x.fill(); x.lineWidth=6; x.strokeStyle="#3b4673"; rr(x,70,Y,W-140,H1,34); x.stroke();
          ["a","b"].forEach((s,z)=>{const rh=H1/2, y=Y+rh*z, W1=won&&m.w===m[s], lose=won&&!W1; if(W1){x.fillStyle="#ffdb81"; rr(x,76,y+6,W-152,rh-12,28); x.fill();} portrait(x,img.av[m[s]],170,y+rh/2,rh*.36,W1?"#1f2638":"#7f8bb8",lose); x.save(); if(lose) x.globalAlpha=e*.45; name(x,m[s],170+rh*.36+34,y+rh/2,56,W1?"#1f2638":"#fff","left",520); x.restore(); if(won) T(x,String(s==="a"?m.sa:m.sb),W-150,y+rh/2+4,58,W1?"#1f2638":"#8792c0",400,"center",120,PXF);}); x.restore(); }); return; }
      const u=t-tc, z=pop(u/.6); T(x,L("แชมป์","CHAMPION"),W/2,350,140,"#ffdb81"); x.save(); x.translate(W/2,830); x.scale(z,z); portrait(x,img.av[d.champ],0,0,330,"#ffdb81"); x.restore(); x.font="150px sans-serif"; x.textAlign="center"; x.fillStyle="#fff"; if(u>.5) x.fillText("🏆",W/2,1220); name(x,d.champ,W/2,1400,120,"#fff","center",W-140); T(x,d.info.name,W/2,1540,60,"#c9d3f2",500); bits(x,u); }});
}
function clipBtn(b,live){ b.append(btn(live?L("🎬 คลิปสรุปถึงตอนนี้","🎬 Recap clip so far"):L("🎬 บันทึกคลิปสรุปงาน","🎬 Save the recap clip"),cupClip,live?"":"go")); }

// Records opt.draw(ctx, t, art) for opt.dur seconds into the site's clip window (preview, download, share).
async function record(o){
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){toast(L("เบราว์เซอร์นี้อัดวิดีโอไม่ได้ ลองใช้ Chrome หรือ Safari รุ่นใหม่","This browser can't record video. Try a recent Chrome or Safari.")); return;}
  const ac=audio(), cv=$("shCanvas"), x=cv.getContext("2d"); SH.again=o.again; clearTimeout(timer);
  $("shTitle").textContent=L("กำลังทำคลิป…","Making your clip…"); $("shText").textContent=L("เปิดหน้านี้ค้างไว้ราว "+Math.round(o.dur)+" วินาที อย่าสลับแอปหรือปิดจอ","Keep this page open for about "+Math.round(o.dur)+" seconds. Don't switch apps.");
  $("shVideo").hidden=true; cv.hidden=false; ["shDl","shShare","shAgain"].forEach(i=>$(i).hidden=true); $("shClose").textContent=L("ยกเลิก","Cancel"); $("shFill").style.width="0%"; modal("shortsVeil",true);
  const token={}; SH.rec=token; const hold=OSTP.hold; OSTP.hold=true;
  const img=await o.prep(), bufs={}; for(const m of o.music) try{bufs[m[0]]=await ostBuffer(m[0]);}catch(e){}
  const free=()=>{OSTP.hold=hold; plan();}; if(SH.rec!==token){free(); return;}
  const st=cv.captureStream(30); let dest=null, bus=null; const src=[]; try{dest=ac.createMediaStreamDestination(); bus=ac.createGain(); bus.connect(dest); bus.connect(ac.destination); fxOut(); FXC.connect(dest); dest.stream.getAudioTracks().forEach(t=>st.addTrack(t));}catch(e){dest=null;}
  const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(m=>MediaRecorder.isTypeSupported(m))||"";
  let rec; try{rec=new MediaRecorder(st,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:8000000});}catch(e){rec=new MediaRecorder(st);} const chunks=[]; rec.ondataavailable=e=>{if(e.data&&e.data.size) chunks.push(e.data);}; SH.rec=rec;
  o.draw(x,0,img); rec.start(250); const t0=performance.now(), a0=ac?ac.currentTime+.02:0; let gap=0, lastF=t0;
  if(bus) for(const [k,at,vol,fa,fl] of o.music){ if(!bufs[k]) continue; const s=ac.createBufferSource(), g=ac.createGain(); s.buffer=bufs[k]; s.connect(g); g.connect(bus); g.gain.setValueAtTime(vol,a0); g.gain.setValueAtTime(vol,a0+fa); g.gain.linearRampToValueAtTime(0,a0+fa+fl); s.start(a0+at); s.stop(a0+fa+fl+.05); src.push(s); }
  let h=(o.hits||[]).slice().sort((a,b)=>a[0]-b[0]);
  await new Promise(res=>{const f=()=>{ if(SH.rec!==rec) return res(); const n=performance.now(), t=(n-t0)/1000; gap=Math.max(gap,n-lastF); lastF=n; while(h.length&&t>=h[0][0]) sfx(h.shift()[1]); try{x.setTransform(1,0,0,1,0,0); x.globalAlpha=1; o.draw(x,Math.min(t,o.dur),img);}catch(e){console.error(e)} $("shFill").style.width=Math.min(100,t/o.dur*100)+"%"; if(t>=o.dur) return res(); SH.raf=requestAnimationFrame(f); }; SH.raf=requestAnimationFrame(f);});
  src.forEach(s=>{try{s.stop()}catch(e){}}); const cancel=SH.rec!==rec; await new Promise(r=>{ if(rec.state==="inactive") return r(); rec.onstop=r; try{rec.stop()}catch(e){r()} }); try{dest&&FXC.disconnect(dest); bus&&bus.disconnect();}catch(e){} st.getTracks().forEach(t=>t.stop()); free(); if(cancel) return; SH.rec=null;
  const type=(rec.mimeType||mime||"video/webm").split(";")[0], ext=type.includes("mp4")?"mp4":"webm"; SH.blob=new Blob(chunks,{type}); if(SH.url) URL.revokeObjectURL(SH.url); SH.url=URL.createObjectURL(SH.blob); SH.name=o.name+"."+ext; SH.text=d.info.name+" · choice-cursed-draft.vercel.app";
  const vd=$("shVideo"); vd.src=SH.url; vd.hidden=false; cv.hidden=true; $("shTitle").textContent=L("คลิปพร้อมแล้ว!","Your clip is ready!");
  $("shText").textContent=ext.toUpperCase()+" · 1080×1920 · "+Math.round(o.dur)+L(" วินาที"," seconds")+(gap>1500?L(" · มีช่วงที่หน้าจอหยุดระหว่างอัด แนะนำให้ทำใหม่"," · the screen paused while recording, so try again"):ext==="webm"?L(" · ถ้าแอปไหนไม่รับไฟล์ WebM ให้แปลงเป็น MP4 ก่อน"," · if an app won't take WebM, convert it to MP4 first"):"");
  const a=$("shDl"); a.href=SH.url; a.download=SH.name; a.textContent=L("⬇ ดาวน์โหลด","⬇ Download"); a.hidden=false; $("shShare").hidden=!(navigator.canShare&&navigator.canShare({files:[new File([SH.blob],SH.name,{type})]})); $("shShare").textContent=L("📤 แชร์","📤 Share"); $("shAgain").hidden=false; $("shAgain").textContent=L("🔁 ทำใหม่","🔁 Again"); $("shClose").textContent=L("ปิด","Close");
}

/* ---------- start ---------- */
// A referee link carries its key after "#", which browsers don't send to the server; it is stored, then removed from the address bar.
function boot(){
  const q=new URLSearchParams(location.search), code=(q.get("cup")||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6), r=/^#ref=([A-Z0-9]{24})$/.exec(location.hash);
  if(code&&r){(me[code]||(me[code]={})).ref=r[1]; saveMe();}
  return open(code||null);
}
// Back in a draft room after a reload: same seat, same rules.
function resume(){ if(!M) return false; play(); posted=false; TEAM_MS=TEAMTIME; const w=setInterval(()=>{if(NET.on){clearInterval(w); if(NET.role==="host"){$("nameA").value=M.A.n; $("nameB").value=M.B.n;} render();}},300); setTimeout(()=>clearInterval(w),15000); return true; }
return {open,boot,resume,get state(){return {c,d,me:me[c]||null,M,sel}},_:{matchClip,cupClip,poll}};
})();
