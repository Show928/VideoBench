"""Start start.py on port 8765 before running."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':900});errs=[]
 p.on('pageerror',lambda e:errs.append(str(e)));p.on('console',lambda m:print(m.text[:200],flush=True) if m.type=='error' else None)
 p.set_default_timeout(25000)
 p.goto('http://127.0.0.1:8765/?manual=1')
 try:
  p.click('#benchLaunch');assert p.locator('#itemB option').count()==19
  assert p.locator('#rateB option').count()==24 and p.locator('#sizeB option').count()==13
  for i in range(1,20):
   p.select_option('#itemB',str(i))
   assert p.is_visible('#downloadB'),i
  p.select_option('#itemB','10')
  p.screenshot(path='/tmp/m.png')
  p.set_input_files('#outB',str(next(Path('materials').glob('M10_1920x1080_30-1*.mp4'))))
  p.fill('#endB','4')
  for j in range(2):
   p.click('#compareB')
   p.wait_for_function(f"()=>document.querySelector('#pastB').options.length==={j+1}||!document.querySelector('#errorB').hidden",timeout=120000)
   assert p.is_hidden('#errorB'),p.inner_text('#errorB')
  assert p.locator('#baselineB option').count()==2
  p.select_option('#baselineB',index=1)
  assert '4 / 4' in p.inner_text('#covered')
  assert '番号不一致\n0' in p.inner_text('#diagB')
  print(p.inner_text('#covered'),p.inner_text('#diagB'),flush=True)
  for sel in ['saveJSON','saveCSV']:
   with p.expect_download() as info:p.click('#'+sel)
   assert info.value.path().stat().st_size>100
  p.locator('#reportB').evaluate("e=>e.scrollIntoView({block:'start'})")
  p.screenshot(path='/tmp/r.png')
  p.set_viewport_size({'width':390,'height':844})
  p.locator('#bench').evaluate('e=>e.scrollTop=0')
  p.screenshot(path='/tmp/mobile.png')
  assert p.locator('#bench').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  p.set_viewport_size({'width':1280,'height':900})
  p.goto('http://127.0.0.1:8765/?easy=1')
  p.click('#benchEasy')
  assert p.locator('#sizeB option').count()==5 and p.locator('#rateB option').count()==12
  p.select_option('#sizeB','1280x720');p.select_option('#rateB','24000/1001')
  p.click('#useEasy')
  p.wait_for_function("()=>window.VEBL_PROFILE?.width===1280")
  print(p.evaluate('VEBL_PROFILE'),errs,flush=True)
  assert not errs
 finally:
  print('errors:',errs,flush=True);p.screenshot(path='/tmp/last.png');b.close()
