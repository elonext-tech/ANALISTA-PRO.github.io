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
 c.window=c;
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
