"""Verify locally built public pages, without a server or external requests."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import re
root=Path('.vercel/output/static').resolve()
scripts=[f.name for f in (root/'_astro').glob('*.js') if 'ty-q41:' in f.read_text(encoding='utf8')]
assert scripts
pages=[root/path.lstrip('/')/'index.html' for path in re.findall('<loc>https://www.tyuanwaterproof.com([^<]+)</loc>',(root/'sitemap-0.xml').read_text())]
assert pages
missing=[p for p in pages if not any(s in p.read_text(encoding='utf8') for s in scripts)]
assert not missing,missing[:8]
print('PASS tracking reference on',len(pages),'sitemap pages')
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',args=['--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking'])
 for lang in ['','es/','fr/','th/','ar/','vi/','pt-br/']:
  events=[]
  def serve(route):
   req=route.request
   u=urlsplit(req.url)
   if u.netloc!='localhost:45171':return route.abort()
   if u.path=='/api/visitor-events/':
    d=req.post_data_json;events.append(d)
    return route.fulfill(json={'id':d['id'],'result':'saved'})
   path=(root/u.path.lstrip('/')).resolve()
   if root not in path.parents:return route.abort()
   if path.is_dir():path=path/'index.html'
   if path.is_file() and path.suffix in ['.html','.js','.css']:return route.fulfill(path=path)
   route.abort()
  c=b.new_context(service_workers='block',viewport={'width':390 if lang else 1440,'height':850})
  c.route('**/*',serve)
  p=c.new_page()
  p.goto('http://localhost:45171/'+lang+'contact/',wait_until='domcontentloaded')
  p.wait_for_timeout(200)
  p.evaluate("""()=>{document.addEventListener('click',e=>e.preventDefault(),true);
  for(const q of ['a[href^="https://wa.me/"]','a[href^="mailto:"]']){
   const a=Array.from(document.querySelectorAll(q)).find(x=>x.offsetWidth>0&&x.textContent.includes(q.includes("mailto")?"@":"+86"));const url=a.href;a.click();if(a.href!==url)throw Error('modified href');
   const s=getSelection();s.selectAllChildren(a);document.execCommand('copy')
  }
  const s=getSelection();s.selectAllChildren(document.querySelector('[data-public-copy="address"]'));document.execCommand('copy');
  }""")
  p.wait_for_timeout(300)
  kinds=[e['kind'] for e in events]
  assert kinds.count('page')==1 and 'email' in kinds and 'whatsapp' in kinds,(lang,kinds)
  targets=[e.get('target') for e in events]
  assert all(x in targets for x in ['copy-email','copy-whatsapp','copy-address']),(lang,targets)
  assert len(set(e['session'] for e in events))==1
  print('PASS',lang or 'en','page, email, WhatsApp, 3 copy actions, shared session')
  c.close()
 b.close()
