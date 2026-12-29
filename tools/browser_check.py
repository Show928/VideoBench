"""Chromium native-resolution integration test. Use --full for the unmodified 256 samples."""
from pathlib import Path
import http.server,json,os,sys,threading
from playwright.sync_api import sync_playwright
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:%s/'%server.server_port
full='--full' in sys.argv
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--video-threads=2','--disable-dev-shm-usage'])
    page=browser.new_page()
    failures=[]
    page.on('pageerror',lambda e:failures.append(str(e)))
    if not full:
        # In-memory test fixture only. One adjacent pair in the resolution scene.
        html=Path('index.html').read_text()
        html=html.replace('const samples=rawPlan.map((sample,index)','const samples=rawPlan.slice(16,18).map((sample,index)')
        html=html.replace("if(typeof media.analyzeContinuousTemporal==='function'){","if(false){")
        page.route('**/?master=*',lambda r:r.fulfill(body=html,content_type='text/html'))
    for profile in ('4k','8k','hd'):
        if os.getenv('ONLY') and os.environ['ONLY']!=profile:continue
        page.goto(url+'?master='+profile+'&easy=1')
        page.wait_for_selector('#formatChoice')
        assert page.input_value('#formatChoice')==profile
        page.set_input_files('#exportFile',page.evaluate('VEBL_PROFILE.file'))
        page.click('#analyzeBtn',timeout=60000)
        page.wait_for_function('()=>!__veblScreenFlow.getState().processing && !!VEBL.standaloneMeasurementUI.getLastReport()',timeout=14400000 if full else 180000)
        result=page.evaluate("""()=>{const r=VEBL.standaloneMeasurementUI.getLastReport(); return {
          pixel:r.summary.pixelFidelityScore,score:r.summary.overallScore,matched:r.settings.clockAudit.matched,
          count:r.frameResults.length,detail:r.settings.nativeDetail[0],timeline:r.settings.timeline.status,
          plan:r.comparisonContext.conditions.samplingPlanSha256,history:__veblSessionHistorySnapshot().length
        }}""")
        print(profile,result,flush=True)
        n=256 if full else 2
        assert result['count']==n and result['timeline']=='pass' and result['pixel']==100
        assert result['history'] and len(result['plan'])==64
        if profile!='hd':
            assert result['matched']==n and result['detail']['contrastRatio']==1
    browser.close()
    assert not failures,failures
server.shutdown()
