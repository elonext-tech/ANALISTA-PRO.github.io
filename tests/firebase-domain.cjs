// Consulta somente a configuração Web pública usada pelo SDK. Sem dados de usuários.
const html=require('node:fs').readFileSync('index.html','utf8');
const key=html.match(/apiKey:"(AIza[\w-]+)",authDomain:"analista-ff.firebaseapp.com"/)?.[1];
const origin='https://elonext-tech.github.io';
async function verify(){
 if(!key)throw Error('Configuração Web ausente');
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/projects?key='+key,{
  headers:{Origin:origin,Referer:origin+'/'},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Consulta indisponível HTTP '+r.status);
 const data=await r.json();
 if(!['analista-ff','1057472479988'].includes(String(data.projectId)))throw Error('Projeto inesperado');
 if(!data.authorizedDomains?.includes(new URL(origin).hostname))throw Error('Domínio não autorizado');
 console.log('O Firebase Authentication reconhece o domínio oficial.');
}
verify().catch(e=>{console.error('::error::'+(['Configuração Web ausente','Projeto inesperado','Domínio não autorizado'].includes(e.message)||/^Consulta indisponível HTTP [0-9]+$/.test(e.message)?e.message:'Não foi possível consultar a configuração'));process.exitCode=1});
