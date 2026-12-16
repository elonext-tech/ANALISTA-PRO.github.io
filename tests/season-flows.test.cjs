const test=require('node:test'),assert=require('node:assert/strict');
const html=require('node:fs').readFileSync('index.html','utf8');
function part(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j);
}
const doc={};
const {ocupacao,posicaoIngresso,datasSel}=new Function('document',
 part('function ocupacao(total','var CORES=[')+';return {ocupacao,posicaoIngresso,datasSel}')(doc);
test('sem limite não coloca a 13ª equipe na espera',()=>{
 assert.equal(ocupacao(13,0),'13/∞');
 assert.match(posicaoIngresso(13,0),/slot 13/);
});
test('espera tem posição própria e não recebe slot',()=>{
 assert.equal(ocupacao(13,12),'12/12');
 assert.equal(posicaoIngresso(13,12),'Lista de espera · 1º');
});
test('seleção vazia e dias lotados não confirmam todas as datas',()=>{
 const e={datas:['a','b']};
 doc.getElementById=()=>({querySelectorAll:()=>[]});
 assert.deepEqual(datasSel(e,e),[]);
 doc.getElementById=()=>({querySelectorAll:()=>[{value:'b'},{value:'antiga'}]});
 assert.deepEqual(datasSel(e,e),['b']);
 doc.getElementById=()=>null;
 assert.deepEqual(datasSel(e,e),[]);
 assert.equal(datasSel({},{}),null);
});
const salvar=new Function('KEYM','apJanela','idDe','crypto',part('function salvarModalidade(','function novo(base)')+';return salvarModalidade')({},()=>({}),(b,k)=>b+'__'+k,require('crypto').webcrypto);
const options={mod:'liga',nome:'Copa',hora:'20:00',fecha:'19:00',datas:['2026-12-17'],vagas:0};
function mock(events){
 const writes=[];
 const fs={collection:()=>({doc:id=>id}),runTransaction:async fn=>{
  const batch=[];
  const key=await fn({get:async id=>({exists:!!events[id],data:()=>events[id]}),
   update:(id,v)=>batch.push([id,v]),set:(id,v)=>batch.push([id,v])});
  writes.push(...batch);
  return key;
 }};
 return {fs,writes};
}
test('não sobrescreve histórico de modalidade removida',async()=>{
 const {fs,writes}=mock({base:{equipes:[{id:'t'}]},base__liga:{ativo:false}});
 const key=await salvar(fs,'base',null,options);
 assert.notEqual(key,'liga');
 assert.equal(writes[0][0],'base__'+key);
 assert.deepEqual(writes[0][1].teamIds,['t']);
 assert.equal(writes[1][1].checkins[0].k,key);
});
test('sem principal não cria evento órfão',async()=>{
 const {fs,writes}=mock({});
 await assert.rejects(salvar(fs,'base',null,options));
 assert.equal(writes.length,0);
});
test('editar e retirar preservam os demais eventos',async()=>{
 const {fs,writes}=mock({base:{checkins:[{k:'liga'},{k:'outro'}]}});
 const x={id:'base__liga',k:'liga'};
 await salvar(fs,'base',x,options);
 assert.equal(writes[1][1].checkins[0].nome,'Copa');
 await salvar(fs,'base',x,null);
 assert.deepEqual(writes.slice(2),[['base__liga',{ativo:false}],['base',{checkins:[{k:'outro'}]}]]);
});
test('cadastro verifica limite, modalidade e troca de conta',()=>{
 let u='a';
 const s={teams:[],activeMode:'normal'};
 const check=new Function('state','uid',part('function equipePendente()', "if(a==='registerteam')")+';return equipePendente()')(s,()=>u);
 assert.equal(check(),'');
 s.teams.length=64;assert.match(check(),/64/);
 s.teams.length=1;s.activeMode='liga';assert.ok(check());
 s.activeMode='normal';u='b';assert.ok(check());
});
test('o envio de foto não troca o arquivo local por uma URL inválida',async()=>{
 const state={photo:'data:image/png;base64,YQ=='};
 const upload=new Function('state','uid','window','fetch','notice','PC_CLOUD_BASE',
 part('async function pcMovePhotosToCloud()', 'async function persist(')+';return pcMovePhotosToCloud')(
 state,()=> 'a',{firebase:{auth:()=>({currentUser:{uid:'a',getIdToken:async()=>''}})}},
 async()=>({ok:true,json:async()=>({})}),()=>{},'');
 await assert.rejects(upload(),/inválido/);
 assert.match(state.photo,/^data:image/);
});
