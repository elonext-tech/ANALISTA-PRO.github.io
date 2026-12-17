const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
function part(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j)+'\n';
}
function setup(){
 const writes={}, notices=[];
 const state={name:'Liga',modeData:{normal:{}},teams:[{name:'A',whatsapp:'private'}],matches:[],clientUpdatedAt:123};
 const tx={get:ref=>ref.get(),set:(ref,data)=>ref.set(data)};
 const db=()=>({runTransaction:fn=>fn(tx),batch:()=>({...tx,commit:async()=>{}}),collection:k=>({where:()=>({limit:()=>({get:async()=>({docs:[]})})}),doc:id=>({
   get:async()=>({exists:true,data:()=>writes.publicChampionships?.[0]?.data||{published:true}}),
   set:async data=>(writes[k]??=[]).push({id,data})
 }),add:async()=>{}})});
 const c={state,writes,notices,db,Blob,URL,uid:()=>'abc',saveLocal(){},pcMovePhotosToCloud:async()=>{},
   clone:structuredClone,pcPublicModes:()=>({normal:{teams:state.teams}}),notice:t=>notices.push(t),
   navigator:{},location:new URL('https://example.org/'),$:()=>null,
   firebase:{firestore:{FieldValue:{serverTimestamp:()=>123}}}};
 c.window=c; c.setTimeout=setTimeout; c.clearTimeout=clearTimeout;
 vm.runInNewContext(part('async function atalhos(u)','window.APLinkCurto={copiar')+'window.APLinkCurto={atalhos,gravar}',c);
 vm.runInNewContext(part('function pcPublicTable(','</script>')+part('function pcCleanFirestore(','\n')+
   part('async function persist(','async function loadCloud(')+part('function espelha(u,c)','function link(c)')+
   "async function publish(){const a='publish';"+part("if(a==='publish'){","if(a==='poster'){")+'}',c);
 return c;
}
for(const action of ['publish','persist'])test('Tabela pública filtrada em '+action,async()=>{
 const c=setup(); await c[action]();
 assert.equal(c.writes.publicChampionships.length,1);
 const {id,data}=c.writes.publicChampionships[0];
 assert.equal(id,'pc-abc'); assert.equal(data.ownerUid,'abc'); assert.equal(data.published,true);
 assert.equal(data.publicModes.normal.teams[0].name,'A');
 assert.doesNotMatch(JSON.stringify(data),/private|modeData|clientUpdatedAt/);
 assert.equal(c.writes.pontoCorrido[0].data.teams[0].whatsapp,'private');
 assert.ok(c.writes.pontoCorrido[0].data.modeData);
 await c.espelha('abc','abcd2345');
 assert.doesNotMatch(JSON.stringify(c.writes.campPub[0].data),/ownerUid|pc-abc|private/);
});
test('Troca de conta interrompe publicação',async()=>{
 const c=setup(); c.pcMovePhotosToCloud=async()=>{c.uid=()=>'outra'};
 await c.publish(); assert.deepEqual(c.writes,{});
});
test('uma publicação atrasada não substitui o resultado mais recente',async()=>{
 const c=setup();
 let release,started;
 const ready=new Promise(resolve=>started=resolve);
 const original=c.db; c.db=()=>({...original(),runTransaction:async fn=>{await new Promise(resolve=>{release=resolve;started()});return original().runTransaction(fn)}});
 const old=c.persist();
 await ready;
 c.state.name='Novo';
 c.db=original;
 await c.persist();
 release([]);
 await old;
 assert.deepEqual(c.writes.publicChampionships.map(x=>x.data.name),['Novo']);
});
test('Ranking segue o servidor sem duplicar listeners ou voltar a dados antigos',()=>{
 const c=setup();
 let subscriptions=0,closed=0,next;
 Object.assign(c,{tab:'ranking',root:{hidden:false},AP_PC_EMPTY:{},render(){c.watchRanking()},
 db:()=>({collection:k=>({doc:id=>({onSnapshot(options,fn){
  assert.equal(k,'pontoCorrido');assert.equal(id,'abc');
  subscriptions++;next=fn;return ()=>closed++;
 }})})})});
 c.state.activeMode='normal';
 vm.runInNewContext(part('let rankSubscription=null;', 'function shell(inner)'),c);
 c.watchRanking();
 const send=(time,metadata={})=>next({exists:true,metadata,data:()=>({activeMode:'normal',teams:[],matches:[],clientUpdatedAt:time})});
 send(200,{fromCache:true});assert.equal(c.state.clientUpdatedAt,123);
 send(150);send(130);assert.equal(c.state.clientUpdatedAt,150);
 assert.equal(subscriptions,1);
 c.tab='dias';c.watchRanking();send(300);
 assert.equal(closed,1);assert.equal(c.state.clientUpdatedAt,150);
});
test('leitura inicial atrasada não apaga rodada recém-salva no painel',async()=>{
 const c=setup();
 let release;
 Object.assign(c,{localStorage:{getItem:()=>null},userKey:()=>'',apPcSwitchAccount(){},AP_PC_EMPTY:{},render(){},
 db:()=>({collection:()=>({doc:()=>({get:()=>new Promise(resolve=>release=resolve)})})})});
 vm.runInNewContext(part('async function loadCloud()', 'const id=()=>Math.random()'),c);
 const pending=c.loadCloud();
 c.persist.revision=1;c.state.name='Nova';
 release({exists:true,data:()=>({teams:[],matches:[],name:'Antiga',clientUpdatedAt:999})});
 await pending;
 assert.equal(c.state.name,'Nova');assert.deepEqual(c.notices,[]);
});

function withPhotos(fetch){
 const c=setup();
 Object.assign(c,{fetch,AbortController,setTimeout,clearTimeout,PC_CLOUD_BASE:'https://example.org'});
 c.firebase.auth=()=>({currentUser:{uid:'abc',getIdToken:async()=>''}});
 c.state.banner='data:image/png;base64,YQ==';
 vm.runInNewContext(part('async function pcMovePhotosToCloud()', 'async function persist('),c);
 return c;
}
test('falha de rede nas fotos preserva banner e pontos no painel e no link',async()=>{
 const c=withPhotos(async()=>{throw TypeError('Failed to fetch')});
 c.state.manualTotals={a:{points:42}};
 assert.equal(await c.persist(),true);
 for(const col of ['pontoCorrido','publicChampionships']){
  const d=c.writes[col][0].data;
  assert.equal(d.banner,'data:image/png;base64,YQ==');
  assert.equal(d.manualTotals.a.points,42);
 }
});
test('403 de upload não aciona a alternativa de rede',async()=>{
 const c=withPhotos(async()=>({ok:false,status:403,json:async()=>({})}));
 assert.equal(await c.persist(),false);
 assert.deepEqual(c.writes,{});
});
test('indisponibilidade do upload respeita o tamanho máximo sem apagar fotos',async()=>{
 const c=withPhotos(async()=>({ok:false,status:503}));
 c.state.teams=Array.from({length:5},()=>({logo:'data:image/png;base64,'+'A'.repeat(180000)}));
 assert.equal(await c.persist(),false);
 assert.deepEqual(c.writes,{});
 assert.ok(c.state.teams.every(t=>t.logo.length>180000));
});
test('sem imagens não depende do token do armazenamento',async()=>{
 const c=withPhotos(async()=>{throw Error('upload inesperado')});
 delete c.state.banner;
 c.firebase.auth=()=>({currentUser:{uid:'abc',getIdToken:async()=>{throw Error('offline')}}});
 assert.equal(await c.persist(),true);
});
test('projeção pública remove dados de acesso e cobrança em profundidade',()=>{
 const c=setup();
 const clean=c.pcPublicTable({teams:[{name:'Demo',perms:{a:true},accessToken:'privado',convite:'privado',payments:[1],players:[{name:'A',whatsapp:'privado',secret:'privado'}]}]});
 assert.deepEqual(JSON.parse(JSON.stringify(clean)),{teams:[{name:'Demo',players:[{name:'A'}]}]});
});
test('recusa dos atalhos não bloqueia o link fixo',async()=>{
 const c=setup();
 c.APLinkCurto.atalhos=async()=>{throw {code:'permission-denied'}};
 await c.publish();
 assert.equal(c.writes.publicChampionships.length,1);
 assert.match(c.notices.at(-1),/camp=pc-abc.*link curto/);
});
test('falha isolada em um espelho preserva os outros',async()=>{
 const c=setup(),calls=[];
 c.APLinkCurto.atalhos=async()=>['a','b'];
 c.APLinkCurto.espelha=async(u,k)=>{calls.push(k);if(k==='a')throw Error()};
 await c.publish();
 assert.deepEqual(calls,['a','b']);
 assert.match(c.notices.at(-1),/link curto/);
});
test('compacta apenas dados idênticos na modalidade ativa',async()=>{
 const c=setup();
 c.state.teams[0].banner='a'.repeat(440000);
 c.state.activeMode='normal';
 c.state.modeData.normal.teams=structuredClone(c.state.teams);
 c.pcPublicModes=()=>({normal:{teams:c.state.teams},liga:{teams:[{name:'B'}]}});
 await c.publish();
 const data=c.writes.publicChampionships[0].data;
 assert.equal(data.teams[0].banner.length,440000);
 assert.equal(data.publicModes.normal.teams,undefined);
 assert.equal(data.publicModes.liga.teams[0].name,'B');
 assert.equal(c.state.modeData.normal.teams[0].banner.length,440000);
 assert.doesNotMatch(JSON.stringify(data),/private/);
});
test('recusa definitiva nunca mostra link publicado',async()=>{
 const c=setup(),db=c.db;
 let writes=0,renewals=0;
 c.firebase.auth=()=>({currentUser:{uid:'abc',getIdToken:async()=>renewals++}});
 c.db=()=>({...db(),collection:k=>k==='publicChampionships'?{doc:()=>({set:async()=>{writes++;throw {code:'permission-denied'}}})}:db().collection(k)});
 await c.publish();
 assert.equal(writes,2);assert.equal(renewals,1);
 assert.match(c.notices.at(-1),/Não foi possível publicar a tabela fixa/);
 assert.equal(c.state.id,undefined);
});
test('visitante anônimo não publica',async()=>{
 const c=setup();
 c.firebase.auth=()=>({currentUser:{isAnonymous:true}});
 await c.publish();assert.deepEqual(c.writes,{});
});
