"""Run from project root with Playwright + Edge. No remote origin or real API."""
import subprocess
from playwright.sync_api import sync_playwright
source=subprocess.check_output(['node','--input-type=module','-e',"""import {buildSync} from 'esbuild';process.stdout.write(buildSync({entryPoints:['src/scripts/visitor-tracking.ts'],bundle:true,write:false,define:{'import.meta.env.PUBLIC_VISITOR_DASHBOARD':'"true"'}}).outputFiles[0].text)"""]).decode()
def scenario(name,init='',mobile=False):
 c=browser.new_context(is_mobile=mobile,viewport={'width':390 if mobile else 1280,'height':800},service_workers='block')
 events=[]; errors=[]
 def route(r):
  req=r.request
  if req.url=='http://localhost:45171/contact/':
   return r.fulfill(content_type='text/html',body='<a href="https://wa.me/000" onclick="return false">WhatsApp</a><a href="mailto:abc@example.invalid">abc@example.invalid</a><input value="private"><div style="height:3000px"></div><script>'+source+'</script>')
  if req.url!='http://localhost:45171/api/visitor-events/':return r.abort()
  e=req.post_data_json;events.append(e)
  if name in ['recover','bad','offline','retryAfter','outage','privacy','restore'] and e['kind']=='page':
   if name=='offline' and len(events)==1:return r.abort()
   if name=='bad':return r.fulfill(status=400)
   if name=='retryAfter' and len(events)==1:return r.fulfill(status=429,headers={'Retry-After':'10'})
   if name in ['outage','privacy'] or (name in ['recover','restore'] and len(events)==1):return r.fulfill(status=503)
  return r.fulfill(json={'id':e['id'],'result':'updated' if e['kind']=='metrics' else 'saved'})
 c.route('**/*',route)
 p=c.new_page();p.on('pageerror',lambda err:errors.append(str(err)))
 p.clock.install()
 if init:p.add_init_script(init)
 p.goto('http://localhost:45171/contact/');p.wait_for_timeout(100)
 def step(ms):
  p.clock.fast_forward(ms);p.wait_for_timeout(100)
 def kinds(k):return [e for e in events if e['kind']==k]
 if name=='longOffline':
  step(120000)
  assert not events
  p.evaluate("Object.defineProperty(navigator,'onLine',{value:true});window.dispatchEvent(new Event('online'))")
  p.wait_for_timeout(200)
  assert len(kinds('page'))==1
 elif name in ['recover','offline','bad','outage','retryAfter','privacy','restore']:
  if name=='privacy':p.evaluate("localStorage.setItem('ty-analytics-off','1')")
  if name=='restore':p.reload();p.wait_for_timeout(120)
  step(3500)
  if name=='retryAfter':assert len(kinds('page'))==1
  step(12000);step(75000);step(75000)
  pages=kinds('page')
  assert len(pages)=={'bad':1,'outage':4,'privacy':1,'restore':3}.get(name,2),(name,pages)
  if name=='restore':assert pages[0]['id'] in [e['id'] for e in pages[1:]]
  else:assert len(set(e['id'] for e in pages))==1
  if name=='privacy':assert not p.evaluate("Object.keys(localStorage).some(k=>k.startsWith('ty-q41:'))")
 elif name in ['DNT','GPC','off']:assert not events
 else:
  if name=='active':
   for _ in range(32):
    p.clock.fast_forward(60000);p.evaluate("window.dispatchEvent(new Event('scroll'))")
  if name=='idle':step(1900000)
  p.locator('a').first.click()
  p.evaluate("""()=>{let s=getSelection();s.selectAllChildren(document.querySelector('a[href^="mailto"]'));document.execCommand('copy')}""")
  p.wait_for_timeout(150)
  assert len(kinds('page'))==(2 if name=='idle' else 1),(name,events)
  assert kinds('page')[-1]['session']==kinds('whatsapp')[0]['session'],name
  assert any(e.get('target')=='copy-email' for e in events),name
  assert 'abc@example' not in str(events)
 assert not errors,(name,errors)
 c.close()
 print('PASS',name)
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='msedge',args=['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'])
 for key,script in {'longOffline':"Object.defineProperty(navigator,'onLine',{value:false,configurable:true})",'recover':'','offline':'','retryAfter':'','bad':'','outage':'','privacy':'','restore':'','DNT':"Object.defineProperty(navigator,'doNotTrack',{value:'1'})",'GPC':"Object.defineProperty(navigator,'globalPrivacyControl',{value:true})",'off':"localStorage.setItem('ty-analytics-off','1')",'storage':"Object.defineProperty(window,'localStorage',{get(){throw Error('denied')}})",'uuid':"Object.defineProperty(crypto,'randomUUID',{value:undefined})",'mobile':'','active':'','idle':''}.items():
  scenario(key,script,key=='mobile')
 browser.close()
