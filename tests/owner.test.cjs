const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync('index.html','utf8');
const code=html.split('<script id="ap-xlive-org">')[1].split('</script>')[0];
function routine(start,end){return code.slice(code.indexOf(start),code.indexOf(end,code.indexOf(start)))}
for(const owner of [true,false]){
  test('gestão e autorização separadas, gestão pelo servidor='+owner,async()=>{
    const u={uid:'uid1234567890'};
    const obs={},db={collection(name){
      return {collection:db.collection,doc(id){this.id=id;return this},async get(opts){assert.equal(opts.source,'server');if(this.id==='gestao'&&!owner)throw Error('permission-denied');return {}},where(){this.list=true;return this},limit(){return this},
      onSnapshot(...args){obs[name+(this.list?'List':'')]=args.find(a=>typeof a==='function');return ()=>{}}};
    }};
    let opened=0;
    const c={usuario:()=>u,fs:()=>db,subs:[],pinta(){},para(){},modo:()=>({camp:'pc-'+u.uid,nome:'A'}),
      ajudante:()=>false,location:{href:'https://example.invalid/'},navigator:{userAgent:'Desktop'},window:{open(){opened++}}};
    vm.runInNewContext(routine('function carrega(u)','function noAr()')+routine('function transmitir()','function clique('),c);
    c.carrega(u);await new Promise(setImmediate);
    assert.equal(Boolean(obs.liveSolicitacoesList),owner);
    for(const [status,metadata,n] of [['aprovado',{fromCache:true},0],['aprovado',{hasPendingWrites:true},0],['sem',{},0],['aprovado',{},1],['banido',{},1]]){
      obs.liveTransmissores({exists:true,metadata,data:()=>({status})});
      assert.equal(c.me.admin,owner);c.transmitir();assert.equal(opened,n);
    }
  });
}
