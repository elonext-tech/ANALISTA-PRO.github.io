const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
for(const f of ['index.html','sensi.html','transmitir.html','404.html']){
 const html=fs.readFileSync(f,'utf8');
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
 test(f+' • sintaxe de '+scripts.length+' scripts',()=>{
  for(const [i,[,attrs,body]] of scripts.entries()){
   if(/type=["'](?:application|text\/template)/i.test(attrs))continue;
   if(/type=["']module/.test(attrs))new vm.SourceTextModule(body);
   else new vm.Script(body,{filename:f+'#'+i});
  }
 })
}
