const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
function section(start,end){
  const a=html.indexOf(start), b=html.indexOf(end,a);
  assert.ok(a>=0&&b>a);
  return html.slice(a,b);
}
function fixture(){
  const auth={currentUser:{uid:'A'}};
  const store=new Map();
  const c={firebase:{auth:()=>auth},current:auth.currentUser,KEY:'main',MAIN:'main',PA:'players',
    defaultState:{config:{}},structuredClone,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    get:k=>store.get(k)??null,parse:JSON.parse};
  vm.createContext(c);
  vm.runInContext(section('function apOwner()', 'function save(s)')+section('function coletar(){\n const uid=apOwner()', 'function montar(tipo)'),c);
  return {c,auth,store};
}
test('backup exclui contas alheias, lista de usuários, convites e registros antigos sem dono',()=>{
  const {c,store}=fixture();
  for(const key of ['main','main__user__B','ap_pontos_corridos_v2_B','players','ap_convite'])store.set(key,'{"secret":"outra conta"}');
  store.set('main__user__A','{"users":[{"email":"outra conta"}],"teams":["Time A"]}');
  store.set('ap_pontos_corridos_v2_A','{"ownerUid":"B","secret":"outra conta"}');
  assert.deepEqual(Object.keys(c.coletar()),['main']);
  assert.deepEqual(JSON.parse(c.coletar().main),{teams:['Time A']});
});
test('login em transição e saída bloqueiam cópia e gravação',()=>{
  const {c,auth,store}=fixture();
  c.apStore({teams:['time A'],users:[{email:'privado'}]});
  assert.ok(!store.get('main__user__A').includes('privado'));
  for(const u of [{uid:'B'},null]){
    auth.currentUser=u;
    assert.equal(Object.keys(c.coletar()).length,0);
    assert.equal(c.state().teams.length,0);
    assert.throws(()=>c.apStore({teams:[]}));
  }
});
test('cada conta tem chave própria e mantém os dados ao retornar',()=>{
  const {c,auth}=fixture();
  c.apStore({teams:['A'],users:[{email:'privado'}]});
  c.current=auth.currentUser={uid:'B'};
  assert.equal(c.state().users.length,0);
  assert.equal(c.state().teams.length,0);
  c.apStore({teams:['B']});
  c.current=auth.currentUser={uid:'A'};
  assert.equal(c.state().teams[0],'A');
});
