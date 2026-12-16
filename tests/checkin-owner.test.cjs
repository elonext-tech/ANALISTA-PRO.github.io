const test = require('node:test');
const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname + '/../index.html', 'utf8');
function part(start,end) {
  const i = html.indexOf(start), j = html.indexOf(end,i);
  assert.ok(i >= 0 && j > i);
  return html.slice(i,j);
}
function setup(failures=0, change=false,docs={}) {
  const writes=[], messages=[];
  let refreshed=0;
  const u={uid:'A',getIdToken:async force=>{
    assert.equal(force,true);refreshed++;
    if(change) u.uid='B';
  }};
  const collection=name=>({doc:id=>({path:name+'/'+id,collection:c=>collection(name+'/'+id+'/'+c),update:async data=>{
    writes.push({name,id,data});
    if(writes.length<=failures) throw {code:'permission-denied'};
  }})});
  const db={collection,runTransaction:fn=>fn({
    get:async r=>({exists:true,data:()=>docs[r.path]||(r.path.startsWith('pcCheckin/')?{}:undefined)}),
    set:(r,data)=>writes.push({path:r.path,data}),
    update:(r,data)=>r.update(data)
  })};
  const X={user:()=>u,db:()=>db,T:(...args)=>messages.push(args)};
  const run=new Function('X','window',`
    const pcId=()=> 'pc-A',baseId=pcId,souDono=()=>true;
    ${part('async function pausar(','function recusar(iid)')}
    return pausar;`)(X,{firebase:{firestore:{FieldValue:{delete:()=>'<delete>'}}}});
  return {run,writes,messages,refresh:()=>refreshed};
}
test('pausa somente o evento selecionado e altera apenas ativo',async()=>{
  const a=setup();
  assert.equal(await a.run(false,'pc-A__liga'),true);
  assert.deepEqual(a.writes,[{name:'pcCheckin',id:'pc-A__liga',data:{ativo:false}}]);
  assert.equal(a.refresh(),0);
});
test('retoma com uma renovação após recusa temporária',async()=>{
  const a=setup(1);
  assert.equal(await a.run(true),true);
  assert.equal(a.refresh(),1);
  assert.equal(a.writes.length,2);
  assert.deepEqual(a.writes[1],a.writes[0]);
});
test('recusa permanente não gera sucesso nem loop',async()=>{
  const a=setup(3);
  assert.equal(await a.run(false),false);
  assert.equal(a.writes.length,2);
  assert.equal(a.messages[0][1],'erro');
});
test('não repete a gravação após trocar de conta',async()=>{
  const a=setup(1,true);
  assert.equal(await a.run(true),false);
  assert.equal(a.writes.length,1);
});
test('rejeita outro dono e modalidade inválida antes de gravar',async()=>{
  const a=setup();
  for(const id of ['pc-B','pc-A__','pc-A__a/b'])assert.equal(await a.run(true,id),false);
  assert.equal(a.writes.length,0);
});
test('barra do dono usa a ocupação atual da central mesmo com cache público antigo',async()=>{
  const base='pc-A', el={dataset:{base}}, cached={k:'',n:0,ev:{ativo:true,vagas:12}};
  const p=Promise.resolve([cached]);
  const paint=new Function('window','document','cache',`
    const K=()=>({baseId:()=> 'pc-A',sub:()=>'',souDono:()=>true,ev:()=>({})});
    const esc=String,N=Number,nomeMod=()=> 'Diário',carregarLista=()=>cache['pc-A'].p;
    ${part('function statusDe(x)','function barra(){')}
    ${part('function pintarBarra(base)','function atual(base)')}
    return pintarBarra;`)({APXCentral:{_calc:()=>({vaga:Array(6),ev:{vagas:12,ativo:false}})}},
    {getElementById:()=>el},{[base]:{p}});
  paint(base);await p;
  assert.match(el.innerHTML,/6\/12 vagas/);
  assert.match(el.innerHTML,/PAUSADO/);
  assert.match(el.innerHTML,/aria-checked="false"/);
  assert.equal(cached.n,0);
});
test('evento antigo migra cobrança e contato sem expor dados no evento',async()=>{
  const taxa={on:true,pix:'demo'};
  const a=setup(1,false,{'pcCheckin/pc-A':{taxa,zapDono:'demo',equipes:[{id:'time'}]}});
  assert.equal(await a.run(true),true);
  assert.deepEqual(a.writes.slice(1),[
    {path:'pcCheckinPriv/pc-A/config/taxa',data:taxa},
    {path:'pcCheckinPriv/pc-A',data:{taxa,zapDono:'demo'}},
    {name:'pcCheckin',id:'pc-A',data:{ativo:true,taxa:'<delete>',zapDono:'<delete>',cobranca:true,teamIds:['time']}}
  ]);
});
test('pausa preserva valores privados mais recentes',async()=>{
  const a=setup(1,false,{
    'pcCheckin/pc-A':{taxa:{on:true},zapDono:'antigo'},
    'pcCheckinPriv/pc-A':{taxa:{on:false},zapDono:'atual'},
    'pcCheckinPriv/pc-A/config/taxa':{on:false}
  });
  assert.equal(await a.run(false),true);
  assert.equal(a.writes.length,2);
  assert.equal(a.writes[1].data.cobranca,false);
});
