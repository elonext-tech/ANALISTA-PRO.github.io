const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'), tx=fs.readFileSync('transmitir.html','utf8');
const take=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};
test('Seleção de vaga respeita suspensão, fixos e ordem definida',()=>{
 const c={window:{__APXCK:{tms:Number,suspensoAtivo:(e,id)=>e.suspensos.includes(id)}}};
 vm.runInNewContext(take(html,'function apVagas','function apJanela')+take(html,'function ordenar(lst,e,cc)','function suspensoAtivo')+';window.__APXCK.ordenar=ordenar;',c);
 const sn=['s','a','b','c'].map((id,i)=>({id,data:()=>({ciclo:'d',status:'confirmado',em:i})}));
 const e={suspensos:['s'],fixos:['c'],vagas:2};
 assert.equal(c.apVagas(sn,e,{data:'d'}).join(','),'c,a');
 e.ordem={c:'d',o:['b']};assert.equal(c.apVagas(sn,e,{data:'d'}).join(','),'b,c');
});
test('Projeção pública exclui contatos, cobrança, segredos e autoria em todas as modalidades',()=>{
 const c={};vm.runInNewContext(take(html,'function pcPublicTable','</script>'),c);
 const team={name:'OK',password:'sigilo',senha:'sigilo',valorPix:'sigilo',sala:'sigilo',updatedBy:'sigilo',taxa:{valor:'sigilo'},codigo:'sigilo',whatsapp:'sigilo'};
 const data=c.pcPublicTable({teams:[team],publicModes:{liga:{teams:[team]}},matches:[{kills:3}],mvps:['x']});
 assert.equal(data.matches[0].kills,3);assert.equal(data.publicModes.liga.teams[0].name,'OK');
 assert.ok(!JSON.stringify(data).includes('sigilo'));
});
test('Capacidade real usa upload, autorização e vagas ocupadas',()=>{
 const c={limOrg:2,upMbps:100,NIV:{'480p30':{kbps:1000}}};
 vm.runInNewContext(take(tx,'const calcLimite','const pode120')+take(tx,'function livre(','async function sinal')+';this.calc=calcLimite;',c);
 const ocupados=new Map([['a',{lugar:0}],['b',{lugar:1}]]);
 assert.equal(c.calc(),2);assert.throws(()=>c.livre(ocupados,c.calc()));
 ocupados.delete('a');assert.equal(c.livre(ocupados,c.calc()),0);c.upMbps=2;assert.equal(c.calc(),1);
});
test('Aprovação atômica, auditoria e suspensão encerram a sessão',async()=>{
 const mod=await import('../live-admin.js');
 const docs=new Map([['liveSolicitacoes/teste',{status:'pendente',aceiteRegras:true,aceiteEm:1}]]);
 let commits=0;
 const db={collection:c=>({doc:id=>c+'/'+(id||'log')}),runTransaction:async f=>{
  const pending=new Map();await f({get:async k=>({exists:docs.has(k),data:()=>docs.get(k)}),set:(k,v)=>pending.set(k,v),update:(k,v)=>pending.set(k,{...docs.get(k),...v})});
  for(const [k,v] of pending)docs.set(k,v);commits++;
 }};
 mod.iniciar({db,uid:'admin',FV:{serverTimestamp:()=>2}});
 await mod.faz('aprovar','teste','',3);
 assert.equal(commits,1);assert.equal(docs.get('liveTransmissores/teste').limite,3);
 assert.equal(docs.get('liveSolicitacoes/teste').status,'aprovado');assert.equal(docs.get('liveLogs/log').tipo,'aprovar');
 await assert.rejects(mod.faz('aprovar','teste'));assert.equal(commits,1);
 docs.set('lives/teste',{status:'live'});await mod.faz('suspender','teste');
 assert.equal(docs.get('lives/teste').status,'off');assert.equal(docs.get('liveTransmissores/teste').status,'suspenso');assert.equal(commits,2);
});
test('Estado e análises locais nunca recorrem à chave geral de outro perfil',()=>{
 let uid='um';const cache=new Map([['main',JSON.stringify({teams:['antiga']})]]);
 const c={KEY:'main',isAdmin:false,defaultState:{config:{}},window:{firebase:{auth:()=>({currentUser:{uid}})}},localStorage:{getItem:k=>cache.get(k)}};
 vm.runInNewContext(take(html,'function apLocalKey','function save(s){'),c);
 cache.set(c.apLocalKey(c.KEY),JSON.stringify({teams:['Time A']}));
 assert.equal(c.state().teams.length,1);uid='dois';assert.equal(c.state().teams.length,0);
 uid='um';assert.equal(c.state().teams[0],'Time A');
});
test('Retirada escreve todos os espelhos no lote e conserva resultados',async()=>{
 const c={db:()=>({collection:()=>({doc:x=>x})})};
 vm.runInNewContext(take(html,'function gravar(lote,codigos,data)','window.APLinkCurto='),c);
 const ops=[];c.gravar({set:(...args)=>ops.push(args)},['abcd2345','efgh6789'],{published:false,ownerUid:'interno',id:'pc-interno'});
 assert.equal(ops.length,2);
 for(const [,data,options] of ops){assert.equal(data.published,false);assert.equal(options.merge,true);assert.ok(!('ownerUid' in data||'id' in data))}
});
test('Janelas recorrentes não aceitam datas futuras simultaneamente',()=>{
 const c={Date:{now:()=>100},window:{__APXCK:{ciclo:(_,now)=>now===100?{data:'a',inicio:200,limite:180}:now<20000000?{data:'b',inicio:21000000,limite:20000000}:null}}};
 vm.runInNewContext(take(html,'function apJanela(evento)','</script>'),c);
 const j=c.apJanela({});assert.equal(j.a.abre,0);assert.ok(j.b.abre>j.a.fecha);
});
test('Perfil bloqueado prevalece sobre claim e falha offline não concede administração',async()=>{
 const c={window:{}};
 vm.runInNewContext(take(html,'window.apAdminAtivo=', 'window.apEhAdm='),c);
 const user={getIdTokenResult:async()=>({claims:{admin:true}})};
 const allowed=c.window.apAdminAtivo;
 for(const data of [{},{blocked:true},{disabled:true},{active:false},{ative:false},{active:'true'}]){
   assert.equal(await allowed(user,{exists:true,data:()=>data}),false);
 }
 assert.equal(await allowed(user,{exists:true,data:()=>({ative:true})}),true);
 assert.equal(await allowed(user,{exists:false}),true);
 assert.equal(await allowed(user,{exists:false,offline:true}),false);
 assert.equal(await allowed({...user,isAnonymous:true},{exists:false}),false);
});
