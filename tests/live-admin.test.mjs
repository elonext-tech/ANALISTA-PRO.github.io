import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const src = await readFile(new URL('../live-admin.js', import.meta.url));
const { iniciar, faz, abrir } = await import('data:text/javascript;base64,' + src.toString('base64'));
const pedido = 'liveSolicitacoes/u', canal = 'liveTransmissores/u';
const FV = { serverTimestamp: () => 123 };
function ambiente(negado = false) {
  const docs = { [pedido]: { status:'pendente', aceiteRegras:true, aceiteEm:1 } };
  const logs = [];
  const db = {
    collection: c => ({ doc: u => c + '/' + u, add: async v => logs.push(v) }),
    async runTransaction(cb) {
      const copia = structuredClone(docs);
      await cb({
        get: async k => ({exists:k in copia, data:() => copia[k]}),
        set: (k,v) => { copia[k] = v; },
        update: (k,v) => Object.assign(copia[k],v)
      });
      if (negado) throw new Error('negado');
      Object.assign(docs,copia);
    }
  };
  iniciar({ db, uid:'admin', FV });
  return { docs, logs };
}
test('aprovação conjunta e decisão repetida', async () => {
  const {docs,logs} = ambiente();
  await faz('aprovar','u','','15');
  assert.equal(docs[pedido].status,'aprovado');
  assert.equal(docs[canal].limite,15);
  await assert.rejects(faz('recusar','u'),{code:'alterado'});
  assert.equal(logs.length,1);
});
test('exige consentimento, limites válidos e ausência de bloqueio', async () => {
  const {docs,logs} = ambiente();
  for (const lim of [0,201,2.4,'abc']) await assert.rejects(faz('aprovar','u','',lim),{code:'invalido'});
  docs[pedido].aceiteRegras = false;
  await assert.rejects(faz('aprovar','u'),{code:'sem_pedido'});
  docs[pedido].aceiteRegras = true;
  for (const status of ['suspenso','banido']) {
    docs[canal] = {status};
    await assert.rejects(faz('aprovar','u'),{code:'bloqueado'});
  }
  assert.equal(logs.length,0);
});
test('falha simulada de autorização não grava metade da decisão', async () => {
  const {docs,logs} = ambiente(true);
  await assert.rejects(faz('aprovar','u'),/negado/);
  assert.equal(docs[pedido].status,'pendente');
  assert.equal(docs[canal],undefined);
  assert.equal(logs.length,0);
});
test('motivo da recusa fica fora do log', async () => {
  const {docs,logs} = ambiente();
  await faz('recusar','u','privado');
  assert.equal(docs[pedido].motivo,'privado');
  assert.ok(!JSON.stringify(logs).includes('privado'));
});
test('painel expira lives localmente e pausa oculto', async t => {
  const eventos = {}, timers = {}, corpo = {}, leituras = [];
  let presente = true;
  const painel = { setAttribute(){}, addEventListener(){}, remove(){}, querySelector: s => s === '.corpo' ? corpo : {focus(){}} };
  globalThis.document = {
    hidden:false, getElementById: () => true, createElement: () => painel, body:{appendChild(){}},
    addEventListener:(k,f) => { eventos[k] = f; }, removeEventListener(){}
  };
  globalThis.window = {APLive:{presente: uid => presente && uid === 'u'}};
  t.mock.method(globalThis,'setInterval',(f,n) => { timers[n]=f; return n; });
  t.mock.method(globalThis,'clearInterval',n => delete timers[n]);
  t.after(() => { eventos.keydown({key:'Escape'}); delete globalThis.document; delete globalThis.window; });
  const db = {collection:c => ({
    where(){return this;}, limit(){return this;},
    async get(opts){
      assert.equal(opts.source,'server');
      leituras.push(c);
      return c === 'lives' ? [{ id:'u', data:() => ({uid:'outro',titulo:'Transmissão'}) }] : [];
    }
  })};
  abrir({db,uid:'admin',FV});
  await new Promise(setImmediate);
  assert.match(corpo.innerHTML,/Transmissão/);
  await timers[30000]();
  assert.deepEqual(leituras,['liveSolicitacoes','liveTransmissores','lives','lives']);
  presente = false;
  timers[1000]();
  assert.doesNotMatch(corpo.innerHTML,/Transmissão/);
  document.hidden = true;
  eventos.visibilitychange();
  await timers[30000]();
  assert.equal(leituras.length,4);
});
test('suspensão e encerramento são atômicos e reativar não reinicia o vídeo', async () => {
  for (const negado of [true,false]) {
    const {docs} = ambiente(negado);
    docs[canal]={status:'aprovado'};
    docs['lives/u']={status:'live'};
    if (negado) await assert.rejects(faz('suspender','u'),/negado/);
    else await faz('suspender','u');
    assert.equal(docs[canal].status,negado?'aprovado':'suspenso');
    assert.equal(docs['lives/u'].status,negado?'live':'off');
    if (!negado) {
      await faz('reativar','u');
      assert.equal(docs['lives/u'].status,'off');
    }
  }
});
