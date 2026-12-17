const vm=require('node:vm'), test=require('node:test'),assert=require('node:assert/strict');
const html=require('fs').readFileSync('index.html','utf8');
const src=html.slice(html.indexOf('async function openPublicChampionship()'),html.indexOf("if(new URLSearchParams(location.search).has('camp'))",html.indexOf('async function openPublicChampionship()')));
async function open(id='abcd2345'){
 const timers=new Map(),fields={pubReason:{},pubRetry:{}};
 const c={location:{search:'?camp='+id},URLSearchParams,AbortController,encodeURIComponent,navigator:{onLine:true},
  timers,fields,setTimeout(f,t){timers.set(t,f);return t},clearTimeout(t){timers.delete(t)},
  document:{body:{append(){}},head:{append(){}},getElementById:id=>fields[id],createElement:()=>({setAttribute(){}})},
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
