const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('index.html','utf8'); const a=src.indexOf('const MODES={'),b=src.indexOf('function setSolo',a);
const elements={};const el=k=>elements[k]??={value:'',textContent:'',className:''};let archived=[];
const ctx={H:{mode:'box',surrUnder:'A'},S:{phase:'done',round:5,fields:['test']},U:{},NET:{on:false},BAN:{A:2,B:1},HEX:{A:'x',B:'y'},P:['A','B'],els:{A:[{}],B:[{}]},
 archive:()=>archived.push(ctx.H.mode),stopTimer:()=>{},fresh:round=>({phase:'idle',round}),say:()=>{},store:()=>{},fillBetOpts:()=>{},NOFS:()=>false,COLOR:()=>ctx.H.mode==='color',
 $:el,document:{body:{classList:{toggle:()=>{}}}},MODEINFO:Object.fromEntries(['box','chaos','double','color','gym','cursed','shadow'].map(x=>[x,{n:x}])),applyLang:()=>{},render:()=>{}};
vm.createContext(ctx);vm.runInContext(src.slice(a,b),ctx);
vm.runInContext('setMode("chaos")',ctx);
assert.equal(ctx.H.mode,'chaos');assert.equal(ctx.S.phase,'idle');assert.equal(ctx.S.round,5);assert.deepEqual(archived,['box']);assert.equal(ctx.H.surrUnder,null);
ctx.S={phase:'done',round:6};vm.runInContext('setMode("double")',ctx);assert.equal(ctx.S.phase,'idle');assert.deepEqual(archived,['box','chaos']);
ctx.S={phase:'cmd',round:7};vm.runInContext('setMode("gym")',ctx);assert.equal(ctx.H.mode,'double');assert.equal(ctx.S.phase,'cmd');
console.log('PASS: completed mode transition archives original mode, resets round state; in-progress switch rejected');
