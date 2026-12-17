const vm=require('node:vm'), test=require('node:test'),assert=require('node:assert/strict');
const html=require('fs').readFileSync('index.html','utf8');
const src=html.slice(html.indexOf('async function openPublicChampionship()'),html.indexOf("if(new URLSearchParams(location.search).has('camp'))",html.indexOf('async function openPublicChampionship()')));
async function open(id='abcd2345'){
 const timers=new Map(),fields={pubReason:{},pubRetry:{}};
 const c={location:{search:'?camp='+id},URLSearchParams,AbortController,encodeURIComponent,navigator:{onLine:true},
  timers,fields,setTimeout(f,t){timers.set(t,f);return t},clearTimeout(t){timers.delete(t)},
  document:{addEventListener:(event,fn)=>c[event]=fn,body:{append(){}},head:{append(){}},getElementById:id=>fields[id],createElement:()=>({setAttribute(){}})},
  sessionStorage:{getItem:()=>true},localStorage:{removeItem(){}},
  db:()=>({collection:col=>({doc:key=>({onSnapshot(options,next,error){Object.assign(c,{col,key,options,next,error});return ()=>c.stopped=true}})})}),
  renderPublicPremium:data=>c.view=data};
 c.window=c;
 await vm.runInNewContext(src+';openPublicChampionship()',c);
 return c;
}
test('cache vazio seguido de confirmação do servidor abre a modalidade correta',async()=>{
 const c=await open('pc-User001__liga');
 assert.equal(c.key,'pc-User001');assert.equal(c.options.includeMetadataChanges,true);
 c.next({exists:false,metadata:{fromCache:true}});
 assert.equal(c.view,undefined);
 c.next({exists:true,metadata:{fromCache:false},data:()=>({published:true,publicModes:{liga:{name:'Liga'}}})});
 assert.equal(c.view.name,'Liga');assert.equal(c.timers.size,0);
});
test('link curto usa leitura pública quando o canal fica parado',async()=>{
 const c=await open();
 c.fetch=async(url,opt)=>{
  assert.ok(url.endsWith('/campPub/abcd2345'));assert.equal(opt.credentials,'omit');
  return {ok:true,json:async()=>({fields:{published:{booleanValue:true},teams:{arrayValue:{values:[{integerValue:'2'}]}}}})};
 };
 await c.timers.get(2200)();assert.equal(c.view.teams[0],2);
 c.error({code:'permission-denied'});assert.equal(c.__apPcPublicSource,undefined);assert.ok(c.stopped);
});
test('sem resposta sai do carregamento e permite tentar novamente',async()=>{
 const c=await open();c.timers.get(15000)();
 assert.equal(typeof c.fields.pubRetry.onclick,'function');assert.ok(c.stopped);
});
test('dados locais ou despublicados não são exibidos',async()=>{
 const c=await open();c.next({exists:true,metadata:{fromCache:true},data:()=>({published:true})});
 c.next({exists:true,data:()=>({published:false})});
 assert.equal(c.view,undefined);assert.ok(c.stopped);
});
test('HTTP acompanha resultados até a conexão contínua voltar',async()=>{
 const c=await open();
 c.scrollY=0;c.requestAnimationFrame=()=>{};c.document.querySelector=()=>null;
 let n=0;
 c.fetch=async()=>({ok:true,json:async()=>({fields:{published:{booleanValue:true},name:{stringValue:String(++n)}}})});
 await c.timers.get(2200)();
 await c.timers.get(20000)();
 assert.equal(c.view.name,'2');
 c.next({exists:true,data:()=>({published:true,name:'3'})});
 assert.equal(c.view.name,'3');
 assert.equal(c.timers.size,0);
});
test('App Check atrasado recebe nova tentativa antes de expirar',async()=>{
 const c=await open();
 let tries=0;
 c.firebase={appCheck:()=>({getToken:async()=>++tries===1?{}:{token:'demo'}})};
 c.fetch=async(url,{headers})=>headers['X-Firebase-AppCheck']==='demo'?
  {ok:true,json:async()=>({fields:{published:{booleanValue:true},name:{stringValue:'Liga'}}})}:{status:403};
 await c.timers.get(2200)();
 assert.ok(c.timers.has(750));
 await c.timers.get(750)();
 assert.equal(c.view.name,'Liga');assert.ok(!c.timers.has(15000));
});
test('falha temporária recupera, retirada da publicação encerra o acesso',async()=>{
 const c=await open();
 c.fetch=async()=>({status:503});
 await c.timers.get(2200)();
 c.fetch=async()=>({ok:true,json:async()=>({fields:{published:{booleanValue:true}}})});
 await c.timers.get(750)();assert.equal(c.view.published,true);
 c.fetch=async()=>({status:403});await c.timers.get(20000)();
 assert.ok(c.stopped);assert.equal(c.__apPcPublicSource,undefined);
});
test('links vazios ou inválidos são recusados antes de consultar o banco',async()=>{
 for(const id of ['','a/b','pc-x__..']){
  const c=await open(id);assert.match(c.document.body.innerHTML,/inválido/);assert.equal(c.key,undefined);
 }
});
test('falha no contador não interrompe o campeonato',async()=>{
 const c=await open();
 c.sessionStorage={getItem:()=>null,setItem(){},removeItem(){}};
 c.firebase={firestore:{FieldValue:{serverTimestamp:()=>0}}};
 c.db=()=>({collection:()=>({add:async()=>{throw Error('contador')}})});
 c.next({exists:true,data:()=>({published:true,name:'Visível'})});
 assert.equal(c.view.name,'Visível');assert.ok(!c.stopped);
});
test('aba oculta pausa o prazo até o visitante voltar',async()=>{
 const c=await open();
 c.document.hidden=true;c.visibilitychange();
 assert.equal(c.timers.size,0);
 c.fetch=async()=>({ok:true,json:async()=>({fields:{published:{booleanValue:true}}})});
 c.document.hidden=false; c.visibilitychange();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.view.published,true);assert.equal(c.timers.has(15000),false);
});
