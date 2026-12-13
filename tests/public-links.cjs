const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function extract(start,end){
  const i=html.indexOf(start),j=html.indexOf(end,i+start.length);
  assert.ok(i>=0&&j>i,start);
  return html.slice(i,j);
}
function setup(query){
  const location=new URL('https://example.invalid/ANALISTA-PRO.github.io/'+query);
  const c={URL,URLSearchParams,location,history:{replaceState(_,t,u){location.href=u}},
    navigator:{onLine:true},localStorage:{removeItem(){c.purged=true},setItem(){}},
    document:{body:{append(){}},head:{append(){}},createElement:()=>({setAttribute(){}}),getElementById:()=>null},
    clearTimeout(){},addEventListener(){},renderPublicPremium(v){c.view=v},
    db:()=>({collection:collection=>({doc:id=>({onSnapshot(opts,next,error){Object.assign(c,{collection,id,opts,next,error})}})})})};
  c.window=c;
  vm.createContext(c);
  vm.runInContext(extract('window.APLinks=','</script>')+extract('async function openPublicChampionship()', "if(new URLSearchParams(location.search).has('camp'))"),c);
  return c;
}
test('public sharing strips private parameters, preserves site path and encodes values',()=>{
  const c=setup('?k=SECRET&t=1&owner=owner&ajudante=private#route');
  assert.equal(c.APLinks.url('camp','a+b&c'),'https://example.invalid/ANALISTA-PRO.github.io/?camp=a%2Bb%26c');
});
test('public tables omit private fields in nested modes and preserve rankings',()=>{
  const {APLinks}=setup('');
  const src={users:[1],publicModes:{normal:{teams:[{name:'A',whatsapp:'private',email:'private'}]}},modeData:{},scores:[1]};
  assert.deepEqual(JSON.parse(JSON.stringify(APLinks.table(src))),{publicModes:{normal:{teams:[{name:'A'}]}},scores:[1]});
  assert.equal(src.publicModes.normal.teams[0].email,'private');
});
test('signed-out legacy mode uses base document, waits for server, revocation clears table',async()=>{
  const c=setup('?camp=pc-User001__liga');
  await c.openPublicChampionship();
  assert.equal(c.collection,'publicChampionships');assert.equal(c.id,'pc-User001');assert.ok(c.opts.includeMetadataChanges);
  const data=()=>({published:true,publicModes:{liga:{name:'Liga'}}});
  c.next({exists:true,data,metadata:{fromCache:true}});assert.equal(c.view,undefined);
  c.next({exists:true,data});assert.equal(c.view.name,'Liga');
  c.error({code:'permission-denied',message:'private'});
  assert.equal(c.__apPcPublicSource,undefined);assert.ok(c.purged);assert.match(c.document.body.innerHTML,/Sem permissão/);assert.doesNotMatch(c.document.body.innerHTML,/private/);
});
test('short links use campPub, deleted tournament is hidden',async()=>{
  const c=setup('?camp=abcd2345');await c.openPublicChampionship();
  assert.equal(c.collection,'campPub');assert.equal(c.id,'abcd2345');
  c.next({exists:false});assert.match(c.document.body.innerHTML,/não publicado/);
});
test('empty or malformed links do not request a different document',async()=>{
  for(const q of ['','pc-user%2F1','pc-User001__','pc-User001__a__b']){
    const c=setup('?camp='+q);await c.openPublicChampionship();
    assert.equal(c.collection,undefined);assert.match(c.document.body.innerHTML,/inválido/);
  }
});
test('signed-out checklist preserves sub-event and routes malformed IDs to an error',()=>{
  for(const id of ['pc-User001__abc','pc-User/001']){
    const c=setup('?checklist='+encodeURIComponent(id)+'&t=1&k=ABCDEF');
    c.Q=c.location.searchParams;c.APXPub={pagina(text){c.message=text},carregando(){},esperarDb(fn){fn({collection:name=>({doc:id=>({get(){c.lookup=[name,id]}})})})},comTempo(){return new Promise(()=>{})}};
    vm.runInContext(extract('function paginaPc(id){','function botaoVisita(){')+'(function(){'+extract("if(Q.has('camp'))botaoVisita();",'if(document.readyState')+')()',c);
    if(id.includes('/')){assert.match(c.message,/inválido/);assert.equal(c.lookup,undefined)}
    else assert.deepEqual(c.lookup,['pcCheckin',id]);
  }
});
test('failed code batch never caches uncommitted credentials',async()=>{
  const c=setup('');
  Object.assign(c,{priv:{codes:{}},baseId:()=>'pc-Test',times:()=>[{id:'x'}],codigo:()=>'ABCDEF',APXHash:{hcod:()=>'digest'},
    X:{J:()=>({}),lsGet(){},lsSet(){c.cached=true},db:()=>({batch:()=>({set(){},commit(){return Promise.reject(Error('offline'))}}),collection:()=>({doc(){}})})}});
  vm.runInContext(extract('function garantirHash(id,fs)','function publicar(soTimes'),c);
  await assert.rejects(c.garantirCodigos(),/offline/);
  assert.deepEqual(c.priv.codes,{});assert.equal(c.cached,undefined);
});
test('configuração Firebase coincide no transmissor e na página principal',()=>{
  const tx=require('node:fs').readFileSync(require('node:path').join(__dirname,'../transmitir.html'),'utf8');
  const config=s=>s.match(/apiKey:"[^"]+",authDomain:"analista-ff.firebaseapp.com",projectId:"analista-ff",storageBucket:"analista-ff.firebasestorage.app",messagingSenderId:"1057472479988",appId:"1:1057472479988:web:39a86ce56880d3641554a1"/)?.[0];
  assert.ok(config(html)&&config(html)===config(tx),'Configurações Web divergentes');
});
test('publicação manual e automática usam o mesmo filtro de dados',()=>{
  assert.equal(html.split('pcCleanFirestore(APLinks.table({...state,publicModes:pcPublicModes()}))').length-1,2);
  assert.ok(!html.includes('const payload=pcCleanFirestore(clone(state))'));
});
test('remoção de ajudante também invalida convite em um único lote',async()=>{
  const c=setup('');
  const actions=[];
  c.firebase={firestore:{FieldValue:{delete:()=>'-'}}};
  const db={collection:n=>({doc:id=>n+'/'+id}),batch:()=>({
    delete:r=>actions.push(r),update:(r,x)=>actions.push(r,x.convite),commit:async()=>actions.push('commit')
  })};
  await assert.rejects(c.APLinks.revokeHelper(db,'pc-Teste','pc-Outro__uid'));
  await c.APLinks.revokeHelper(db,'pc-Teste__liga','pc-Teste__uid');
  assert.deepEqual(actions,['pcAjudantes/pc-Teste__uid','pcCheckinPriv/pc-Teste','-','commit']);
});
