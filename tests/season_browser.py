import shutil
from playwright.sync_api import sync_playwright
s=open('index.html').read()
def piece(a,b):
 i=s.index(a)
 return s[i:s.index(b,i)]
draft=piece("if(a==='draftbanner'||","if(a==='registerteam')")
public=piece('function ocupacao(total','var CORES=[')+piece('function statusDe(x)','function barra(){')+piece('function desenha(){var me=eu(base,id)','top.onclick=function(ev){var b=ev.target.closest')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
 for width in [360,1440]:
  t=b.new_page(viewport={'width':width,'height':820})
  t.set_default_timeout(2500)
  t.set_content('<input id="name" value="Equipe Demo"><input id="logo" type=file><div class=apPcPlayerField><span></span><input value="Ana"><button data-index="0">Teste</button></div><main></main>')
  t.set_input_files('#logo','icon-192.png')
  t.evaluate("""()=>{const draftPlayers=[{}],state={teams:[]},uid=()=>1,readImage=async()=> 'data:image/png;base64,AAA',notice=console.log,btn=document.querySelector('button');
  btn.onclick=()=>{const a='draftphoto';"""+draft+"}}")
  with t.expect_file_chooser() as picker:t.click('button')
  picker.value.set_files('icon-192.png')
  t.wait_for_selector('img',state='attached')
  assert t.input_value('#name')=='Equipe Demo' and t.locator('#logo').evaluate('el=>el.files.length')==1
  t.evaluate("""()=>{const top=document.querySelector('main'),base='pc-demo',id=base,vg=0,e={ativo:true,vagas:0,treino:'Liga'},cc={datas:['2026-12-20','2026-12-21'],aberto:true},eu=()=>({teamId:'12'}),pubSt={},st={lst:Array.from({length:13},(_,i)=>({id:String(i)})),fora:{}},eqs=st.lst.map(x=>({...x,nome:'Time '+x.id})),N=Number,esc=String,DSC=[],modDe=logoH=quando=hhmm=dBR=corDe=linkDe=String,busca=null,aberto=true;
  """+public+"""window.draw=desenha;desenha()}""")
  assert '13/∞' in t.inner_text('main') and not t.locator('.esp').count()
  t.locator('input[type=checkbox]').first.uncheck()
  t.evaluate('draw()')
  assert t.locator('input:checked').count()==1
  t.close()
  print(width,'ok')
 b.close()
