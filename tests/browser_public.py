"""Use local Firebase compat SDK files. No outgoing browser traffic."""
import sys,json
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
sdk=Path(sys.argv[1])
base='https://example.org/'
def fulfill(route):
 u=urlsplit(route.request.url)
 if u.hostname=='example.org':
  path=Path(u.path.strip('/') or 'index.html')
  if path.is_file() and path.resolve().is_relative_to(Path.cwd()):return route.fulfill(path=path)
 if u.hostname=='www.gstatic.com' and (sdk/Path(u.path).name).is_file():return route.fulfill(path=sdk/Path(u.path).name,headers={'Access-Control-Allow-Origin':'*'},content_type='application/javascript')
 if u.hostname=='firestore.googleapis.com' and '/documents/publicChampionships/' in u.path:
  def f(x):
   if type(x)==dict:return {'mapValue':{'fields':{k:f(v) for k,v in x.items()}}}
   if type(x)==list:return {'arrayValue':{'values':[f(v) for v in x]}}
   return {{bool:'booleanValue',str:'stringValue',int:'integerValue'}[type(x)]:x}
  names=['Equipe Azul','Verde']
  data=dict(published=True,name='Torneio local',teams=[dict(id=str(i),name=n,players=[dict(name='Jogador '+str(i))]) for i,n in enumerate(names)],matches=[],scores=[12,9],killPoint=1)
  return route.fulfill(json=f(data)['mapValue'],headers={'Access-Control-Allow-Origin':'*'})
 route.abort()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (390,1366):
  t=b.new_page(viewport={'width':width,'height':850},has_touch=width<600,is_mobile=width<600,service_workers='block',reduced_motion='reduce')
  errors=[]
  t.on('pageerror',lambda exc: errors.append(str(exc)[:150]))
  t.route('**/*',fulfill)
  t.goto(base+'?camp=pc-Visitante001',wait_until='domcontentloaded')
  t.wait_for_timeout(5800)
  print(width,errors[:5],t.locator('body').inner_text()[:100],flush=True)
  assert t.locator('.apxk-eq').count()==2
  t.locator('[data-filtro-equipe]').fill('azul')
  t.wait_for_timeout(300)
  assert t.locator('.apxk-eq:visible').count()==1
  assert t.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert not errors,errors
  t.close()
 b.close()
