"""Render the existing 16 scenes on an actual-size canvas, keeping fractional time."""
from material import ROOT, Fraction,np
import base64,io,shutil,os
from PIL import Image
def easyframes(p):
 from playwright.sync_api import sync_playwright
 html=(ROOT/'index.html').read_text(encoding='utf-8')
 js=html[html.index('const SCENES=['):html.index('const SCENE_STARTS=')]+html[html.index('function seeded(seed)'):html.index('function drawAlpha(')]
 w,h=p['width'],p['height'];fps=float(Fraction(p['rate']))
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROME') or (pw.chromium.executable_path if os.path.isfile(pw.chromium.executable_path) else shutil.which('chromium')),args=['--no-sandbox'])
  page=b.new_page()
  page.evaluate('''([w,h,f])=>{
  const W=1920,H=1080,SCENE_DURATIONS=[6,7,6,7,6,7,6,7,6,7,6,7,6,7,8,11];'''+js+'''
  let cv=document.createElement("canvas");cv.width=w;cv.height=h;
  let c=cv.getContext("2d",{alpha:false});
  window.paint=([s,t,n])=>{
   c.setTransform(w/W,0,0,h/H,0,0);drawScene(c,s,t,f,n);c.resetTransform();
   if([1,2,4,8,9,15].includes(s)) [1,2,3,4,8].forEach((z,j)=>{
     for(let x=0;x<340*w/W;x+=z){c.fillStyle=(x/z)%2?(s==4?"#f03522":"#fff"):(s==4?"#008080":"#111");c.fillRect(Math.round((60+360*j)*w/W)+x,Math.round(900*h/H),z,Math.round(24*h/H))}
   });
   return cv.toDataURL().split(',')[1]
  }}''',[w,h,fps])
  for s,(first,end) in enumerate(zip(p['bounds'],p['bounds'][1:])):
   for n in range(first,end):
    if n==first or s>=9:
     raw=page.evaluate('v=>paint(v)',[s,(n-first)/fps,n])
     arr=np.array(Image.open(io.BytesIO(base64.b64decode(raw))).convert('RGBA'))
    for j in range(18):arr[32:64,w//2+j*32:w//2+(j+1)*32,:3]=255 if j==17 or (j<16 and n&(32768>>j)) else 16
    yield (memoryview(arr).cast('B'),)
  b.close()
