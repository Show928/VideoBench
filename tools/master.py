"""Run from project root with Python, Playwright Chromium, FFmpeg/libx264 and g++."""
from pathlib import Path
import argparse, base64, os, re, subprocess as sp, tempfile, hashlib, json
from playwright.sync_api import sync_playwright
html=Path('index.html').read_text()
durations=json.loads(re.search(r'const SCENE_DURATIONS=(\[.*?\])',html)[1])
def fragment(a,b):
    i=html.index(a)
    return html[i:html.index(b,i)]
js=fragment('const SCENES=[','const SCENE_STARTS=')+fragment('function seeded(seed)','function drawAlpha(')
js=js.replace('  ·  t=${t.toFixed(3)}s  ·  frame=${frame}', '  ·  SDR BT.709')
js=js.replace('FRAME ${String(frame).padStart(5,\'0\')}','FRAME ID / 16 BIT').replace('TIME ${((frame/fps)||0).toFixed(4)}s / EXPECTED FPS','MSB FIRST / FPS')
draw="""([i,k,fps,n])=>{
const W=1920,H=1080,SCENE_DURATIONS="""+str(durations)+';\n'+js+"""
const cv=document.createElement('canvas');cv.width=W*k;cv.height=H*k;
const c=cv.getContext('2d',{alpha:false});c.scale(k,k);
drawScene(c,i,i===12?2:0,fps,n);
c.resetTransform();
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
if([1,2,4,8,9,15].includes(i)){
 const colors=i===4?['#f03522','#008080']:['#101010','#f0f0f0'];
 for(let j=0;j<5;j++){
  let a=(60+360*j)*k,y=900*k,s=[1,2,3,4,8][j];
  for(let x=0;x<340*k;x+=s)rect(a+x,y,s,24*k,colors[(x/s)%2])
 }
}
if(i===15)for(let y=144*k;y<880*k;y++)rect(72*k,y,750*k,1,y%2?'#eee':'#111');
if(i===14){
 rect(72*k,352*k,1152*k,150*k,'#080b10');
 for(let j=0;j<16;j++)rect((80+j*64)*k,368*k,48*k,112*k,n&(32768>>j)?'#fff':'#222');
 for(let j=0;j<2;j++)rect((1120+j*64)*k,368*k,48*k,112*k,j?'#fff':'#222')
}
// Fixed 16-bit clock strip plus black and white calibration cells
let x=cv.width/2;
for(let j=0;j<18;j++)rect(x+j*32,32,32,32,(j===17||j<16&&(n&(32768>>j)))?'#fff':'#111');
return cv.toDataURL().split(',')[1]
}"""
def build(page,k,fps,tmp):
    name=f'VEBL_{2160 if k==2 else 4320}p{fps}_SDR_v3.mp4'
    stream=tmp/'video.h264'
    with stream.open('wb') as out:
        t=0
        for i,d in enumerate(durations):
            print(name,i+1,flush=True)
            png=base64.b64decode(page.evaluate(draw,[i,k,fps,t*fps]))
            packet=sp.check_output(f'ffmpeg -v error -framerate {fps} -i pipe:0 -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:v libx264 -threads 3 -preset ultrafast -refs 2 -qp 10 -x264-params weightp=1:scenecut=0:level={5.2 if k==2 else 6.2} -f h264 pipe:1'.split(),input=png)
            append(out,packet,i,k,fps,t,d)
            t+=d
    mux(stream,name,fps)
def append(out,packet,i,k,fps,t,d):
    # Mark the IDR long-term so each P picture can reference the same pristine plate.
    a,b=packet.split(b'\0\0\1\x65')
    assert b[0]==0x88 and b[1]==0x84, b[:4].hex()
    out.write(a+b'\0\0\1\x65'+b[:1]+bytes([b[1]|1])+b[2:])
    sp.run([str(tmp/'motion'),*map(str,[i,k,fps,t,d])],stdout=out,check=True)
def mux(stream,name,fps):
    sp.run(['ffmpeg','-v','error','-n','-r',str(fps),'-i',str(stream),'-c','copy','-video_track_timescale',str(fps*1000),'-movflags','+faststart',str(name)],check=True)
    print(name,Path(name).stat().st_size,hashlib.sha256(Path(name).read_bytes()).hexdigest())
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--profile',choices=['4k','8k','all'],default='all')
 args=parser.parse_args()
 with tempfile.TemporaryDirectory() as work,sync_playwright() as pw:
    tmp=Path(work)
    sp.run(['g++','-O3','tools/motion.cpp','-o',tmp/'motion'],check=True)
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
    page=browser.new_page()
    original=next(Path('.').glob('VEBL_Universal*mp4'))
    assert hashlib.sha256(original.read_bytes()).hexdigest()=='6dadb504ff3886050e5b9a4f8c1c308608b62a61f47e5a5625804ece238eed37'
    out=Path('generated')
    out.mkdir(exist_ok=True)
    os.chdir(out)
    for k,fps in [(2,60),(4,120)]:
        if args.profile in ('all','4k' if k==2 else '8k'):build(page,k,fps,tmp)
    browser.close()
