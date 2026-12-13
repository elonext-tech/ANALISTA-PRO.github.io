const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const tx=fs.readFileSync('transmitir.html','utf8');
const origin='https://elonext-tech.github.io';
test('retorno de e-mail e configuração Web do transmissor',()=>{
 const urls=[...html.matchAll(/sendEmailVerification\(\{url:'([^']+)'/g)];
 assert.ok(urls.length>=4);
 for(const [,url] of urls)assert.equal(url,origin+'/ANALISTA-PRO.github.io/');
 const key=s=>s.match(/AIza[\w-]+/)?.[0];
 assert.ok(key(html)&&key(html)===key(tx));
});
function setup(native=false,anonymous=false){
 const btn={style:{}},msg={classList:{add(){},remove(){}},setAttribute(){}};
 let action='';
 const location=new URL(origin);
 const auth=()=>({currentUser:anonymous?{isAnonymous:true,linkWithPopup(){action='link'}}:null,
 signInWithPopup(){action='popup';throw {code:'auth/unauthorized-domain',message:'private'}}});
 auth.GoogleAuthProvider=class{setCustomParameters(){}};
 const firebase={auth,apps:[{}]};
 const code=html.split('<script id="ap-auth-google-visitante-final">')[1].split('</script>')[0];
 vm.runInNewContext(code,{window:{firebase,location},firebase,location,navigator:{userAgent:native?'AnalistaProNative/1':'Chrome'},document:{getElementById:k=>({googleSignInBtn:btn,authMsg:msg})[k]}});
 return {btn,msg,location,action:()=>action,click:()=>btn.onclick({preventDefault(){},stopImmediatePropagation(){}})};
}
test('erro de domínio mostra orientação e libera nova tentativa',async()=>{
 const x=setup();await x.click();assert.equal(x.action(),'popup');assert.equal(x.btn.disabled,false);
 assert.ok(x.msg.textContent.includes('elonext-tech.github.io'));assert.ok(!x.msg.textContent.includes('private'));
});
test('login Android usa a integração nativa',async()=>{
 const x=setup(true);await x.click();assert.equal(x.location.href,'analistapro://login');assert.equal(x.action(),'');
});
test('visitante preserva a opção de vincular conta',async()=>{
 const x=setup(false,true);await x.click();assert.equal(x.action(),'link');
});
test('Android abre o Live com nome Unicode completo e sem parâmetros extras',()=>{
 const src=html.slice(html.indexOf('function autorizadoLive()'),html.indexOf('function clique(ev)',html.indexOf('function autorizadoLive()')));
 assert.ok(html.includes('class="aplv-tx" data-a="tx" href="'));
 for(const nome of ['a'.repeat(29)+'ç'.repeat(32),'🏆'.repeat(70)+' & #1','Liga & Série A']){
  const location={href:origin+'/ANALISTA-PRO.github.io/'};
  vm.runInNewContext(src+';transmitir({},a)', {URL,a:{setAttribute(k,v){location[k]=v}},location,modo:()=>({camp:'pc-abc',nome}),navigator:{userAgent:'Android'},APK:'com.analistapro.live',setTimeout(){},usuario:()=>({uid:'abc'}),uidAt:'abc',me:{status:'aprovado'},ajudante:()=>false});
  assert.ok(location.href.includes('#Intent;scheme=analistapro;package=com.analistapro.live;'));
  assert.equal(location.href.split('#')[0],'intent://live?camp=pc-abc&nome='+encodeURIComponent(nome));
 }
});
test('download público direto inclusive sem JavaScript e na página de recuperação',()=>{
 const url='https://github.com/elonext-tech/ANALISTA-PRO.github.io/releases/download/android-1.18-teste/ANALISTA-PRO.apk';
 assert.ok(html.includes('<a id="downloadApkBtn" href="'+url+'"'));
 assert.ok(fs.readFileSync('404.html','utf8').includes('href="'+url+'"'));
});

test('Live bloqueia troca de conta, revogação e ajudantes no toque',()=>{
 const src=html.slice(html.indexOf('function autorizadoLive()'),html.indexOf('function clique(ev)',html.indexOf('function autorizadoLive()')));
 for(const [id,status,helper] of [['outra','aprovado',false],['abc','suspenso',false],['abc','aprovado',true]]){
  let blocked=false;
  vm.runInNewContext(src+';transmitir(ev,{})',{usuario:()=>({uid:id}),uidAt:'abc',me:{status},ajudante:()=>helper,ev:{preventDefault(){blocked=true}}});
  assert.ok(blocked);
 }
});
