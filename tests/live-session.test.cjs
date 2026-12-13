const test=require('node:test'), assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('fs').readFileSync('index.html','utf8');
const code=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const id='Owner00123',now=1800000000000,campeonatoId='pc-'+id;
const data=(start=now-5000)=>({campeonatoId,status:'live',inicio:{toMillis:()=>start}});
function simulate(){
 const parent={insertBefore(b){b.parentNode=this;ctx.box=b}},root={parentNode:parent};
 const ctx={navigator:{onLine:true},URLSearchParams,location:{search:'?camp='+campeonatoId},
  Date:{now:()=>now},document:{getElementById(){},addEventListener(){},querySelector:()=>root,
   createElement:()=>({setAttribute(){},dataset:{},firstChild:{},remove(){ctx.box=null}})},
  firebase:{apps:[{}],auth:()=>({onAuthStateChanged(){}}),firestore:()=>({collection:()=>({doc:()=>({
   onSnapshot(opts,next,error){ctx.receive=(d,m={})=>next({exists:!!d,metadata:m,data:()=>d});ctx.error=error;return ()=>{}}
  })})})},MutationObserver:class{observe(){}},setTimeout(fn,ms){ctx.timer=fn;ctx.ms=ms},clearTimeout(){},addEventListener(){}};
 ctx.window=ctx;
 vm.runInNewContext(code('ap-live-session')+';'+code('ap-xlive-js'),ctx);
 return ctx;
}
test('sessão inválida ou de outro dono nunca aparece',()=>{
 const c=simulate();
 for(const d of [null,{},data(now+1000),data(now-14400000),data(NaN),{...data(),status:'off'},{...data(),campeonatoId:'pc-Outro'}]){
  c.receive(d);assert.ok(!c.box);
 }
});
test('cache e gravação pendente não anunciam live, expiração remove sem novo evento',()=>{
 const c=simulate();
 c.receive(data(),{fromCache:true});assert.ok(!c.box);
 c.receive(data(),{hasPendingWrites:true});assert.ok(!c.box);
 c.receive(data());assert.match(c.box.innerHTML,/Verificar transmissão/);
 assert.doesNotMatch(c.box.innerHTML,/Assistir ao vivo|🔴/);
 assert.equal(c.ms,14395000);c.Date.now=()=>now+14400000;c.timer();assert.ok(!c.box);
});
test('perda de permissão, fim, modo e rede',()=>{
 const c=simulate();
 c.receive(data());c.error();assert.ok(!c.box);
 c.receive(data());c.receive({...data(),status:'off'});assert.ok(!c.box);
 assert.equal(c.apLiveStart(data(),id,campeonatoId+'__liga'),0);
 c.navigator.onLine=false;c.receive(data());assert.ok(!c.box);
});
