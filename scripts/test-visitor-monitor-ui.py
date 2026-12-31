"""Offline admin component smoke test. No database or network."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os, sys
def read(path):
    return Path(path).read_text(encoding="utf8")
css="\n".join(read("src/styles/visitor-"+s+".css") for s in ("insights","themes","operations"))
insights=read('src/scripts/visitor-insights.js')
reports=read("src/scripts/visitor-reports.js").split("function aggregateVisits")[0]
table=insights[insights.index("const table ="):insights.index("const csvBtn")]
health=read("src/scripts/visitor-health.js")
html="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>天元 V4.1 · 本地采集预览</title><style>"""+css+"""</style><body><main><h2>天元访客面板 V4.1 · 本地快照</h2><p>只展示采集时的服务器与额度汇总。没有接入线上访客库，页面入库列留空。</p><div id="sub"><div class="health41"></div></div></main>
<script>const localDate=ms=>new Date(ms+28800000).toISOString(),day=i=>localDate(base-i*86400000).slice(0,10);
"""+table+reports+health+"""
function draw(m,n){healthDays=n;window.base=m.at;document.querySelector('.health41').innerHTML=monitorPanels(m,day(n-1),day(0));}
</script>"""
with sync_playwright() as w:
    b=w.chromium.launch(channel="msedge",args=["--disable-background-networking"])
    page=b.new_page()
    page.route("**/*",lambda route:route.abort())
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_content(html)
    page.evaluate("""()=>{
        const at=Date.now(),vals={edge_requests:[60,100],fluid_duration:[90,100],function_invocations:[80,100],fast_data_transfer:[2,100],fast_origin_transfer:[1,10],fluid_cpu_duration:[0.1,4]};
        window.base=at;
        window.m={at,logsAt:at,failed:[],hours:{[day(1)+' 00']:[1234,345,211],[day(2)+' 23']:[555,400,288]},vercel:{at,values:vals},neon:{at,values:{compute:[95,100],storage:[11,1e9],transfer:[20,5e9]}}};
        draw(m,7);
    }""")
    assert page.locator("progress").count()==9
    assert "计算 紧急" in page.locator(".monitorNotice").first.inner_text()
    assert page.locator(".metric strong").all_inner_texts()==["1,789","745","499"]
    for width in (390,1440):
        page.set_viewport_size({"width":width,"height":900})
        for theme in ("","dark","lily","sand"):
            page.evaluate("t=>document.body.className=t",theme)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,theme)
    page.evaluate("draw({...m,failed:['neon'],logsAt:m.at-86400000},1)")
    assert '更新失败' in page.locator(".monitorNotice").first.inner_text()
    assert '过期' in page.locator(".monitorNotice").first.inner_text()
    assert '暂无完整小时' in page.locator(".monitorNotice").last.inner_text()
    page.evaluate("draw(m,30)")
    assert page.locator("table").last.locator("tbody tr").count()==30
    page.evaluate("""()=>{
      window.moduleNo=8;window.$=id=>document.getElementById(id);
      window.btn=(label,action)=>'<button onclick="'+action+'">'+label+'</button>';
      healthSnapshot={time:Date.now(),days:[],errors:[],monitor:m};
      paintHealth();
    }""")
    assert page.locator('#sub progress').count()==9
    page.get_by_role("button",name="今天",exact=True).click()
    assert "暂无完整小时" in page.locator(".monitorNotice").last.inner_text()
    page.get_by_role("button",name="近 7 天",exact=True).click()
    assert "499" in page.locator("#sub").inner_text()
    page.locator("summary").click()
    page.get_by_placeholder("输入使用率").fill("95")
    assert "优先保障收件" in page.locator("output").last.inner_text()
    assert not errors,errors
    print("PASS desktop/mobile, four themes, coverage, failed/stale sources, 1/7/30 days, thresholds")
    if len(sys.argv)>1:
        snap=json.loads(read(Path(os.environ["LOCALAPPDATA"])/"TianyuanUsage/visitor-monitor-v41.json"))
        page=b.new_page()
        page.route("**/*",lambda route:route.abort())
        page.set_content(html)
        page.evaluate("m=>draw(m,1)",snap)
        assert page.locator('progress').count()==9
        assert "未接入" in page.locator(".metric strong").last.inner_text()
        page.evaluate("""()=>{
          const main=document.querySelector('main'),sub=document.querySelector('#sub');
          const real=sub.firstElementChild;
          const demo=document.createElement('div');
          demo.className='health41';demo.hidden=true;sub.append(demo);
          const title=document.createElement('p');
          const button=document.createElement('button');
          main.insertBefore(button,sub);main.insertBefore(title,sub);
          button.textContent='切换到模拟告警与对照';
          button.setAttribute('onclick', "let demo=document.getElementById('demo'),live=document.getElementById('real');demo.hidden=!demo.hidden;live.hidden=!demo.hidden;this.textContent=demo.hidden?'切换到模拟告警与对照':'返回采集快照';document.querySelector('main>p').hidden=!demo.hidden");
          demo.id='demo';real.id='real';
          const at=Date.now();window.base=at;healthDays=1;
          const example={at,logsAt:at,failed:[],hours:{},vercel:{at,values:{edge_requests:[800000,1000000],function_invocations:[600000,1000000],fluid_cpu_duration:[3.6,4],fast_data_transfer:[20,100],fast_origin_transfer:[2,10],fluid_duration:[60,360]}},neon:{at,values:{compute:[96,100],storage:[100000000,1e9],transfer:[200000000,5e9]}}};
          healthDays=7;
          example.hours[day(1)+' 12']=[125,42,35];example.hours[day(1)+' 13']=[200,63,56];
          demo.innerHTML='<p class="monitorNotice attention">模拟场景 · 全部数字均为测试数据，不代表实际用量或访客记录。</p>'+monitorPanels(example,day(6),day(0));
          document.querySelectorAll('script').forEach(n=>n.remove());
        }""")
        page.locator("main>button").click()
        assert page.locator("#demo").is_visible() and not page.locator("#real").is_visible()
        assert '计算 紧急' in page.locator("#demo").inner_text()
        page.locator("main>button").click()
        assert not page.locator("#demo").is_visible()
        Path(sys.argv[1]).write_text(page.content(),encoding="utf8")
    b.close()
