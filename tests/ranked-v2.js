const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
let full=fs.readFileSync('index.html','utf8'); let src=full.slice(full.indexOf('/* Ranked Challenge V2:'),full.indexOf('$('+'"rkGoal"'+').addEventListener'));
const saved={};
const ctx={console,JSON,Date,Number,Math,URL,localStorage:{getItem:k=>saved[k]||null,setItem:(k,v)=>saved[k]=v},L:(th,en)=>en,
 SOLO:()=>true,COLOR:()=>false,QUICK:()=>true,pname:()=>"Tester",itemAt:()=>null,koAt:(p,i)=>i===0,fName:x=>x,monoType:()=>null,
 S:{phase:"done",id:111,team:{A:[0,1,2,3,4,5]},megaSlot:{A:null},backup:{A:null},lock:{A:0},teraMark:{A:[]},curse:0,mono:{A:null},fields:[],ranked:{style:"quick",goal:"five"}},
 H:{mode:"cursed"},rkRender:()=>{},renderFab:()=>{}};
vm.createContext(ctx);vm.runInContext(src,ctx);const run=x=>vm.runInContext(x,ctx);
// Override UI functions only in the isolated unit harness; keep result logic intact.
run('rkRender=()=>{}; renderFab=()=>{}; setWinner=p=>{rkFirstResult(p);S.winner=p}');
run('rkDB.goal="bo3";rkCapture()');
assert.equal(run('rkDB.entries.length'),1);assert.equal(run('rkDB.entries[0].slots.length'),6);
run('rkCapture();rkAdd("111","W");rkAdd("111","L")');
assert.equal(run('rkDB.entries[0].results.join("")'),'WL');assert.equal(run('rkStatus(rkDB.entries[0])'),'active');
run('rkAdd("111","W");rkAdd("111","W");rkAdd("111","L");rkAdd("111","W")');
assert.equal(run('rkDB.entries[0].results.join("")'),'WLWWL');assert.equal(run('rkStatus(rkDB.entries[0])'),'complete');
run('rkUndo("111")');assert.equal(run('rkStatus(rkDB.entries[0])'),'active');
run('rkAdd("111","W")');assert.equal(run('rkStatus(rkDB.entries[0])'),'complete');
assert.equal(JSON.parse(saved.choiceRankedV2).entries[0].results.join(''),'WLWWW');
run('S.id=112;S.winner=null;S.ranked.goal="bo3";rkCapture();rkAdd("112","W");rkAdd("112","W")');
assert.equal(run('rkStatus(rkFind("112"))'),'complete');
run('S.id=113;S.winner=null;S.ranked.goal="streak";rkCapture();rkAdd("113","W");rkAdd("113","W");rkAdd("113","L")');
assert.equal(run('rkStatus(rkFind("113"))'),'complete');
run('S.id=114;S.winner=null;S.ranked.goal="single";rkCapture();rkAdd("114","L")');
assert.equal(run('rkStatus(rkFind("114"))'),'complete');
run('S.id=115;S.conceded=true;rkCapture()');assert.equal(run('rkFind("115")'),undefined);
run('S.conceded=false;S.id=116;S.phase="cmd";rkCapture()');assert.equal(run('rkFind("116")'),undefined);
run('S.phase="done";S.col={A:0};COLOR=()=>true;rkCapture()');assert.equal(run('rkFind("116").color'),0);assert.equal(run('rkFind("116").slots.length'),0);
run('S.id=117;S.ranked=null;rkCapture()');assert.equal(run('rkFind("117")'),undefined);
run('S.id=118;S.ranked={style:"quick",goal:"single"};COLOR=()=>false;monoType=()=>0;rkCapture()');assert.equal(run('rkFind("118")'),undefined);
run('S.mono.A=0;rkCapture()');assert.equal(run('rkFind("118").mono'),0);
run('S.id=201;S.winner=null;S.ranked={style:"quick",goal:"single",series:"201"};rkCapture();rkCapture()');
assert.equal(run('rkFind("201").teams.length'),1);
run('S.id=202;rkCapture()');
assert.equal(run('rkFind("201").teams.length'),1);
run('S.id=201;rkRecordTeam(rkFind("201"),rkFind("201").teams[0],"W")');
run('S.id=202;S.winner=null;S.team.A[0]=7;rkCapture();rkRecordTeam(rkFind("201"),rkFind("201").teams[1],"L")');
assert.equal(run('rkFind("201").teams[0].slots[0].type'),0);
assert.equal(run('rkFind("201").teams[1].slots[0].type'),7);
run('S.id=203;S.winner=null;rkCapture();rkRecordTeam(rkFind("201"),rkFind("201").teams[2],"W")');
assert.equal(run('rkStatus(rkFind("201"))'),'complete');
assert.equal(run('rkResults(rkFind("201")).join("")'),'WLW');
run('S.id=204;S.winner=null;rkCapture()');
assert.equal(run('rkFind("201").teams.length'),3);
assert.equal(JSON.parse(saved.choiceRankedV2).entries[0].teams.at(-1).results[0],'W');
run('S.id=211;S.ranked.series="211";rkCapture();rkFirstResult("B");S.id=212;rkCapture();rkFirstResult("B");S.id=213;rkCapture()');
assert.equal(run('rkStatus(rkFind("211"))'),'complete');
assert.equal(run('rkFind("211").teams.length'),2);
console.log("PASS: draw snapshot, de-duplication, single/BO3/five/streak, undo, persistence, incomplete/conceded filter, Color snapshot");
