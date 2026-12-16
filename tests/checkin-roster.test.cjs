const {test}=require('node:test');
const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(__dirname+'/../index.html','utf8');
function part(a,b){
 const i=html.indexOf(a),j=html.indexOf(b,i);
 assert.ok(i>=0&&j>i);
 return html.slice(i,j);
}
function setup(cf={},owner=true){
 const c={cic:'hoje',cc:{data:'hoje'},k:{souDono:()=>owner},tmap:{t:{name:'Azul',players:[{name:'Ana'},'Leo',{nome:'Bia'},{name:'<Nick>'}]}},conf:{t:{status:'confirmado',ciclo:'hoje',...cf}},vaga:['t'],espera:[]};
 const ui={busca:''};
 const api=new Function('UI',`
 const esc=x=>String(x).replaceAll('<','&lt;'),logo=banStyle=badges=()=>'';
 ${part('function nomesElenco(', 'function hero(c)')}
 return {nomesElenco,cartao,coluna};
 `)(ui);
 const window={APXCentral:{...api,_calc:()=>c,slotDe:()=>1}};
 const dados=new Function('window',part('function dados(dia){var CT=', 'function txtLista(D)')+';return dados')(window);
 return {c,ui,dados,...api};
}
test('confirmação manual usa cadastro privado sem alterar escalação',()=>{
 const {c,cartao,dados}=setup();
 const card=cartao(c,'t','vaga',0);
 assert.match(card,/Cadastro: Ana · Leo · Bia · &lt;Nick>/);
 assert.ok(!card.includes('<Nick>'));
 assert.match(dados().linhas[0].cadastro,/Ana/);
 assert.equal(c.conf.t.jogadores,undefined);
});
test('prioriza escalação do ciclo e reserva',()=>{
 const {c,nomesElenco,dados}=setup({jogadores:['Lu','Mia'],reserva:'Bob'});
 assert.equal(nomesElenco(c,'t'),'Lu · Mia · Bob (res)');
 assert.equal(dados().linhas[0].cadastro,undefined);
});
test('sem acesso ao cadastro não exibe nomes privados',()=>{
 const {c,nomesElenco,dados}=setup({},false);
 assert.equal(nomesElenco(c,'t'),'');
 assert.equal(dados().linhas[0].cadastro,undefined);
});
test('busca encontra pendente pelo cadastro e ignora escalação antiga',()=>{
 const {c,ui,coluna,dados}=setup({ciclo:'ontem',jogadores:['Antigo']});
 ui.busca='bia';
 const card=coluna(c,'pend','Pendentes',['t'],1);
 assert.match(card,/ainda não confirmou/);
 assert.doesNotMatch(card,/Antigo/);
 assert.equal(dados('ontem').linhas[0].cadastro,undefined);
});
