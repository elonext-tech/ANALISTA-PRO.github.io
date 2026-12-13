const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{webcrypto:crypto}=require('crypto');
const index=fs.readFileSync('index.html','utf8'),moduleText=fs.readFileSync('transmitir.html','utf8').split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/m,''),player=fs.readFileSync('live-player.js','utf8').replaceAll('export ','');
const script=id=>index.split('<script id="'+id+'">')[1].split('</script>')[0];
new vm.Script(script('ap-xlive-org'));new vm.Script(player);
const uid='A1234567890123456',camp='pc-'+uid,now=Date.now(),stamp=(t=now)=>({toMillis:()=>t}),session='a'.repeat(32);
let x={status:'live',campeonatoId:camp,inicio:stamp(now-100000),pulso:stamp(),sessao:session},sub,shown=false,expire;
const listeners={},on=(k,f)=>listeners[k]=f,doc={onSnapshot:(o,f)=>{sub=f;return ()=>{};}},db={collection:()=>({doc:()=>doc})};
const target={parentNode:{insertBefore(b){shown=true;b.parentNode=this;b.nextSibling=target}}};
const ctx={URLSearchParams,location:{search:'?camp='+camp},navigator:{onLine:true},firebase:{apps:[{}],auth:()=>({onAuthStateChanged(){}}),firestore:()=>db},window:{addEventListener:on},document:{getElementById:()=>null,addEventListener:on,querySelector:()=>target,createElement:()=>({setAttribute(){},dataset:{},remove(){shown=false},firstChild:{}})},MutationObserver:class {observe(){}},setTimeout:(f,t)=>{if(t>1e3)expire=f},clearTimeout(){},Date:{now:()=>now}};
ctx.window.firebase=ctx.firebase;
vm.runInNewContext(script('ap-xlive-js'),ctx);
function snap(a=x,m={}){sub({exists:true,metadata:m,data:()=>a})}
snap(x,{fromCache:true});assert(!shown);
snap(x,{hasPendingWrites:true});assert(!shown);
snap();assert(shown);
ctx.Date.now=()=>now+65000;expire();assert(!shown);
ctx.Date.now=()=>now;
for(const patch of [{status:'off'},{pulso:null},{sessao:''},{campeonatoId:camp+'__outro'},{campeonatoId:camp+'extra'},{pulso:stamp(now+10000)},{inicio:stamp(now-14400000)}]){snap({...x,...patch});assert(!shown)}
snap();assert(shown);listeners.offline();assert(!shown);
console.log('OK public visibility, stale timer, ownership, modality, offline, cache, pending, malformed and future data');
let state,stopped=0,frame,onTick,track={readyState:'live',enabled:true,muted:false,stop(){stopped++},getSettings:()=>({height:720})};
const ref={onSnapshot:()=>()=>{},collection:()=>ref,delete:async()=>{},set:async()=>{}};
let approval={status:'aprovado'},approveWatch;const permission={onSnapshot:(o,f)=>{approveWatch=f;return ()=>{}}};
const senderDb={collection:k=>({doc:()=>k==='liveTransmissores'?permission:ref,add:async()=>{}}),runTransaction:f=>f({get:async r=>({data:()=>r===permission?approval:state}),update:(r,a)=>Object.assign(state,a),set:(r,a)=>state=a})};
const elements={prev:{requestVideoFrameCallback:f=>frame=f},camp:{value:'0'},titulo:{value:'mock'}};
const c={crypto,navigator:{onLine:true,userAgent:'PC',mediaDevices:{getDisplayMedia:async()=>({getVideoTracks:()=>[track],getTracks:()=>[track],getAudioTracks:()=>[]})}},document:{getElementById:k=>elements[k]??={},querySelectorAll:()=>[]},window:{},location:{search:''},URLSearchParams,addEventListener:on,setInterval:(f,t)=>{if(t===30000)onTick=f},setTimeout:f=>f(),clearInterval(){},performance,firebase:{auth:()=>({currentUser:{uid},onAuthStateChanged(){}}),firestore:Object.assign(()=>senderDb,{FieldValue:{serverTimestamp:()=>stamp()}})}};
vm.runInNewContext(moduleText+'\n autorizado=auth.currentUser.uid; campIds=["'+camp+'"]; medeTelaHz=async()=>60; medeUpload=async()=>30; window.get=()=>sessao;',c);
(async()=>{
 await c.comeca();assert.equal(state,undefined);assert.equal(stopped,1);

 c.medeUpload=async()=>{frame();return 30};
 approval.status='suspenso';await c.comeca();assert.equal(state,undefined);
 approval.status='aprovado';await c.comeca();assert.equal(state.status,'live');assert.equal(state.sessao.length,32);assert.equal(state.campeonatoId,camp);
 await onTick();assert.equal(state.status,'live');
 state.sessao='b'.repeat(32);await c.encerra('parou');assert.equal(state.status,'live');
 state=null;await c.comeca();assert.equal(state.status,'live');track.onended();await new Promise(setImmediate);assert.equal(state.status,'off');
 state=null;await c.comeca();track.muted=true;await onTick();assert.equal(state.status,'off');
 state=null;track.muted=false;await c.comeca();assert.equal(state.status,'live');c.confere({uid});approveWatch({exists:true,metadata:{},data:()=>({status:'banido'})});await new Promise(setImmediate);assert.equal(state.status,'off');
 console.log('OK sender approval mandatory, revocation, no frames, real callback mock, heartbeat, superseded session, ended and muted tracks');
})().catch(e=>{console.error(e);process.exitCode=1});
(async()=>{
 let timer,channel,notify,created,clock=100,frames=0;
 const viewerRef={set:async a=>created=a,delete:async()=>{},update:async()=>{},onSnapshot:f=>{notify=f;return ()=>{}}};
 const viewerDb={collection:()=>({doc:()=>({collection:()=>({doc:()=>viewerRef})})})};
 const elm={},root={style:{overflow:'auto'}},box={classList:{add(){},remove(){}},dataset:{},querySelector:k=>elm[k]??={style:{},setAttribute(){},videoWidth:720,videoHeight:360,getBoundingClientRect:()=>({width:720,height:360})}};
 const v={window:{firebase:c.firebase},document:{documentElement:root,addEventListener(){},removeEventListener(){}},addEventListener(){},removeEventListener(){},crypto,setInterval:(f,t)=>{if(t===2000)timer=f},clearInterval(){},setTimeout(){},clearTimeout(){},performance:{now:()=>clock},MediaStream:class{},RTCPeerConnection:class{constructor(){channel=this;this.iceGatheringState='complete'}async setRemoteDescription(){}async createAnswer(){return {sdp:'mock'}}async setLocalDescription(a){this.localDescription=a}async getStats(){return [{type:'inbound-rtp',kind:'video',framesDecoded:frames}]}close(){}}};
 vm.runInNewContext(player+'\nmedeHz=async()=>60;',v);
 const result=v.abrir(box,{db:viewerDb,auth:{currentUser:{uid:'viewer'}},sessao:session,dono:uid,ativa:()=>true});
 await new Promise(setImmediate);assert.equal(created.sessao,session);assert.equal(created.v,'viewer');
 await notify({exists:true,data:()=>({offer:'mock',sessao:session})});
 channel.connectionState='connected';channel.onconnectionstatechange();await timer();assert.notEqual(elm['.aplv-tag'].style.display,'');
 clock+=2000;frames=24;await timer();assert.equal(elm['.aplv-tag'].style.display,'');
 clock+=7000;await timer();assert.equal(elm['.aplv-tag'].style.display,'none');
 result.fechar();assert.equal(root.style.overflow,'auto');
 console.log('OK viewer signaling session, connected without frames, decoded frames, stall and fullscreen cleanup');
})().catch(e=>{console.error(e);process.exitCode=1});
