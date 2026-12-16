const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const crypto = require('node:crypto').webcrypto;
const source = require('node:fs').readFileSync('live-player.js','utf8').replace(/^export /gm,'');
const flush = () => new Promise(setImmediate);

async function setup() {
  const state = {now: 100, frames: 0};
  const doc = {
    async set(value) { state.created = value; },
    async delete() { state.deleted = true; },
    async update(value) { state.answer = value.answer; },
    onSnapshot(handler) { state.notify = handler; return () => { state.stopped = true; }; }
  };
  const db = {collection:()=>({doc:()=>({collection:()=>({doc:()=>doc})})})};
  const nodes = {};
  const box = {
    classList:{add(){},remove(){}},dataset:{},
    querySelector(selector) {
      return nodes[selector] ??= {
        style:{display:selector==='.aplv-tag'?'none':''}, setAttribute(){},
        videoWidth:720, videoHeight:360, paused:false,
        getBoundingClientRect:()=>({width:720,height:360})
      };
    }
  };
  const root = {style:{overflow:'auto'}};
  const context = {
    window:{firebase:{firestore:{FieldValue:{serverTimestamp:()=>42}}}},
    document:{
      documentElement:root,fullscreenElement:box,
      async exitFullscreen(){ state.exited = true; },
      addEventListener(){}, removeEventListener(){}
    },
    addEventListener(){},removeEventListener(){},crypto,
    setInterval(fn,ms){ if(ms===2000)state.tick=fn; },
    clearInterval(){},setTimeout(){},clearTimeout(){},
    performance:{now:()=>state.now},MediaStream:class{},
    RTCPeerConnection:class {
      constructor(){ state.channel=this; this.iceGatheringState='complete'; }
      async setRemoteDescription(){}
      async createAnswer(){ return {sdp:'resposta'}; }
      async setLocalDescription(a){ this.localDescription=a; }
      async getStats(){return [{type:'inbound-rtp',kind:'video',framesDecoded:state.frames}];}
      close(){ state.closed=true; }
    }
  };
  vm.runInNewContext(source+'\nmedeHz=async()=>60;',context);
  state.player=context.abrir(box,{db,auth:{currentUser:{uid:'viewer'}},dono:'owner'});
  assert.match(box.innerHTML,/class="aplv-tag" style="display:none"/);
  await flush();
  assert.deepEqual(Object.keys(state.created).sort(),['criadoEm','hz','v','vistoV']);
  await state.notify({exists:true,data:()=>({offer:'mock'})});
  assert.equal(state.answer,'resposta');
  state.channel.connectionState='connected';
  state.channel.onconnectionstatechange();
  state.visible=()=>nodes['.aplv-tag'].style.display!=='none';
  return Object.assign(state,{nodes,root});
}

test('conexão sem vídeo, quadros, pausa, travamento e desconexão',async()=>{
  const s=await setup();
  await s.tick();assert.ok(!s.visible());
  s.frames=24; s.now+=2000;await s.tick();assert.ok(s.visible());
  s.nodes.video.onpause();assert.ok(!s.visible());
  s.frames+=10;s.now+=2000;await s.tick();assert.ok(s.visible());
  s.now+=6100;await s.tick();assert.ok(!s.visible());
  s.frames+=24;s.now+=2000;await s.tick();assert.ok(s.visible());
  s.channel.connectionState='disconnected';s.channel.onconnectionstatechange();
  assert.ok(!s.visible()&&s.closed&&s.deleted);
  s.player.fechar();
});

test('fim restaura a tela e ignora estatísticas antigas',async()=>{
  const s=await setup();
  let resolve;
  s.channel.getStats=()=>new Promise(r=>resolve=r);
  const reading=s.tick();
  const anterior=s.channel.onconnectionstatechange;
  s.player.fim();
  resolve([{type:'inbound-rtp',kind:'video',framesDecoded:10}]);
  await reading;
  assert.equal(s.channel.onconnectionstatechange,null);anterior();
  assert.ok(!s.visible()&&s.stopped&&s.deleted&&s.closed&&s.exited);
  assert.equal(s.root.style.overflow,'auto');
  assert.equal(s.player._estado().conectou,false);
});

test('consulta de estatísticas bloqueada não mantém a etiqueta visível',async()=>{
  const s=await setup();
  s.frames=10;await s.tick();assert.ok(s.visible());
  s.channel.getStats=()=>new Promise(()=>{});
  s.tick();
  s.now+=6100;await s.tick();assert.ok(!s.visible());
  s.now+=9000;await s.tick();assert.ok(s.closed);
  s.player.fechar();
});
