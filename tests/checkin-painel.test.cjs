const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=part('var geracaoPainel=0;', 'function painel()')+part('function carregar(repetiu){','function aviso(t){var p=painel()');
async function open(failures,step){
 const panel={querySelector:()=>({})},seen={tokens:0,renders:0};
 const denied={code:'permission-denied'};
 function ref(name){
  return {doc:()=>ref(name),collection:ref,where:()=>ref(name),
   async get(){if(name===step&&failures-->0)throw denied;return {exists:false,forEach(){}}},
   onSnapshot(next,error){if(name===step&&failures-->0)queueMicrotask(()=>error(denied));return ()=>{}}
  };
 }
 const user={uid:'test',getIdToken:async force=>{assert.ok(force);seen.tokens++}};
 const context={window:{},queueMicrotask,setTimeout,clearTimeout,painel:()=>panel,baseId:()=>'pc-test',pcId:()=>'pc-test',souDono:()=>true,
 X:{user:()=>user,db:()=>({collection:ref}),lsSet(){},lsGet(){},J:()=>({})},subs:[],sub:'',alvo:null,esc:String,desenhar(){seen.renders++}};
 vm.runInNewContext(code+';carregar()',context);
 await new Promise(setImmediate);
 return {...seen,body:panel.innerHTML,subs:context.subs.length};
}
test('Organizador acessa o painel sem renovar uma sessão válida',async()=>{
 const result=await open(0,'pcCheckinPriv');assert.equal(result.tokens,0);assert.equal(result.subs,4);
});
test('Sessão renovada recupera a leitura privada sem duplicar listeners',async()=>{
 const result=await open(1,'pcCheckinPriv');assert.equal(result.tokens,1);assert.equal(result.renders,1);assert.equal(result.subs,4);
});
test('Recusa persistente de confirmação informa etapa e interrompe listeners',async()=>{
 const result=await open(10,'confirmacoes');assert.equal(result.tokens,1);assert.match(result.body,/confirmações/);assert.equal(result.subs,0);
});
test('Leitura privada negada não abre painel com configuração vazia',async()=>{
 const result=await open(10,'pcCheckinPriv');assert.equal(result.renders,0);assert.match(result.body,/configuração privada/);
});
