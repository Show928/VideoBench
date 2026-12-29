"""Native planar test patterns. Frames use zero-based display indices."""
from fractions import Fraction
from pathlib import Path
import numpy as np, subprocess as sp, json, hashlib, math, os, tempfile, re
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'materials'
ITEMS=[dict(id=int(n),key=k,name=name) for k,n,name in re.findall(r"{key:'(\w+)',n:(\d+),cat:'\w+',label:'([^']+)'",(ROOT/'index.html').read_text(encoding='utf-8'))]
assert len(ITEMS)==19
DUR=[110,12,16,16,12,16,16,20,12,20,12,32,30,12,30,12,6,16,20,16]
SEGS=['','端点・灰色|色差・原色|微小段差|乱数面','平坦面|領域境界|粒状負荷|移動境界','線対|周波数掃引|傾斜エッジ|文字・曲線','明暗反転|境界角度|孤立図形|文字・色','明暗ランプ|放射階調|色差ランプ|フェード','色差線対|斜め境界|色差位相|移動色縞','帯域別模様|織物・木目|微細模様|移動模様','黒側|白側|色飽和|明暗ランプ','静止面|移動図形|周期変動|移動と停止','連番|速度段階|低速|静止対照','周期負荷|面積変化|高速移動|カット・回復','進行位置|シーン切替|末尾同期','外周|グリッド|実寸線|画面端','実時間|異なる速度|終端同期','色パッチ|灰色・彩度|境界・階調','面識別|境界値|行・時刻','等速|速度段階|停止・消失|遮蔽','平行移動|折返し|前景・背景|回転','文字|移動輪郭|曲線・模様|停止と移動']
SIZES=['640x360','854x480','1280x720','1920x1080','2560x1440','2048x1080','3840x2160','4096x2160','5120x2880','6144x3456','7680x4320','8192x4320']
RATES='15 24000/1001 24 25 30000/1001 30 48000/1001 48 50 60000/1001 60 72 90 100 120000/1001 120 144 165 200 240000/1001 240 360 480'.split()
def digest(p):
 h=hashlib.sha256()
 with open(p,'rb') as f:
  for b in iter(lambda:f.read(2**20),b''):h.update(b)
 return h.hexdigest()
def probe(p):
 data=json.loads(sp.check_output(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,avi,mpegts,flv,asf,ogg,nut,h264,hevc','-select_streams','v:0','-show_streams','-show_frames','-show_entries','frame=best_effort_timestamp,pkt_duration,duration,pict_type','-of','json',str(p)]))
 return data['streams'][0],data['frames']
def layout(fmt,w,h):
 m=re.fullmatch(r'yuvj?(420|422|444)p(?:(10|12)le)?',fmt)
 if not m:raise ValueError('未対応の画素形式 '+fmt)
 cw=(w+1)//2 if m[1]!='444' else w
 ch=(h+1)//2 if m[1]=='420' else h
 return [(h,w),(ch,cw),(ch,cw)],int(m[2] or 8)
def markers(n):
 b=[(n>>i)&1 for i in range(20)]
 return [0,1]+b+[sum(b[j::4])%2 for j in range(4)]
def roi_for(m,w,h):
 if m==11:return [w//3,h//3,w//3,h//3]
 if m==18:return 'box(profile,frame)'
 if m in [10,12,14]:return [0,h//10,w,h-h//10]
 return [0,0,w,h]
def make(m,size,rate,fmt='yuv420p',rng='tv',codec='avc',color='709',long=False,vfr=False):
 w,h=map(int,size.split('x'));f=Fraction(rate)
 if not (320<=w<=8192 and 180<=h<=8192 and w*h<=8192*4320 and w%2==h%2==0 and 1<=f<=480 and f.numerator<10000000):raise ValueError('寸法またはFPSが範囲外です。偶数寸法を指定してください')
 if not (0<=m<=19 and rng in ['tv','pc'] and color in ['709','601','2020','pq','hlg']):raise ValueError('設定エラー')
 if not m and (size not in [SIZES[i] for i in [2,3,4,6,10]] or rate not in [RATES[i] for i in [1,2,3,4,5,8,9,10,12,13,14,15]] or (fmt,rng,codec,color)!=('yuv420p','tv','avc','709') or vfr):raise ValueError('イージー規格外')
 if long and m not in [12,14] or vfr and m!=14:raise ValueError('対象項目を確認してください')
 shapes,bits=layout(fmt,w,h)
 if color in ['pq','hlg'] and bits<10:raise ValueError('HDR信号には10bit以上を選択してください')
 duration=120 if long else DUR[m]; count=round(duration*f)
 if codec not in ['avc','ffv1','hevc','av1','vp9','prores']:raise ValueError('codec')
 if codec=='avc' and bits==12:raise ValueError('AVCの12bit生成には対応していません')
 if codec=='prores' and fmt!='yuv422p10le':raise ValueError('ProResはyuv422p10leを選択してください')
 name=f'M{m:02}_{w}x{h}_{f.numerator}-{f.denominator}_{fmt}_{rng}_{color}_{codec}'+('_long' if long else '')+('_vfr' if vfr else '')+'_v1'
 scenes=SEGS[m].split('|') if m else []
 boundaries=[round(f*duration*j/len(scenes)) for j in range(len(scenes)+1)] if m else [round(f*int(x)) for x in np.cumsum([0]+json.loads(re.search(r'const SCENE_DURATIONS=(\[.*?\])',(ROOT/'index.html').read_text(encoding='utf-8'))[1]))]
 if not m:scenes=['Scene %02d'%(i+1) for i in range(16)]
 return dict(id=m,name=name,width=w,height=h,rate=str(f),frames=count,seconds=count/float(f),bits=bits,fmt=fmt,range=rng,color=color,codec=codec,vfr=vfr,scenes=scenes,bounds=boundaries,seed=4711,roi=roi_for(m,w,h),version=1)
def box(p,n):
 w,h=p['width'],p['height'];s=np.searchsorted(p['bounds'][1:],n,side='right');i=n-p['bounds'][s];t=i/float(Fraction(p['rate']))
 bw,bh=w//4,h//3
 x=round((w-bw)*(.5-.42*math.cos(t*2 if s==1 else t)))
 return int(x),h//3,bw,bh,float(t*.45 if s==3 else 0)
def frames(p):
 m,w,h=p['id'],p['width'],p['height'];f=float(Fraction(p['rate']));shapes,bits=layout(p['fmt'],w,h)
 scale=2**(bits-8);dtype=np.uint8 if bits==8 else np.dtype('<u2')
 lo,hi=(16*scale,235*scale) if p['range']=='tv' else (0,256*scale-1)
 def code(a,c=False):
  low,high=((16*scale,240*scale) if c and p['range']=='tv' else (lo,hi))
  norm=(a-128)/224+.5 if c else (a-16)/219
  return np.rint(np.clip(norm,0,1)*(high-low)+low).astype(dtype)
 y,x=np.ogrid[:h,:w];X=x.astype('f')/w;Y=y.astype('f')/h
 noise=np.random.default_rng(4711).integers(-65,66,(h,w),dtype=np.int16)
 a=np.full((h,w),128,np.float32);u=a.copy();v=a.copy()
 widths=np.array([1,2,3,4,8,16,32,8])[x*8//w]
 stripe=((x//widths)%2*2-1)
 for s,(first,end) in enumerate(zip(p['bounds'],p['bounds'][1:])):
  a.fill(128);u.fill(128);v.fill(128)
  if m in [1,8,15]:
   if (m,s) in [(1,0),(8,0),(8,1),(15,1)]:
    a[:]=np.array([16,17,18,19,20,64,96,126,128,160,190,231,232,233,234,235])[x*16//w] if m!=8 else (16 if s==0 else 235)+(1 if s==0 else -1)*(x*16//w)/scale
   elif (m,s) in [(1,1),(8,2),(15,0)]:
    a[:]=np.array([180,162,131,112,84,65,35,16])[x*8//w];u[:]=np.array([128,44,147,63,193,109,212,128])[x*8//w];v[:]=np.array([128,136,44,52,204,212,120,128])[x*8//w]
    if m==8:u[:]=16+224*X;v[:]=240-224*Y
   elif m==1 and s==3:a[:]+=noise;u[:]+=noise//3;v[:]-=noise//3
   else:a[:]=16+219*np.where(Y<.5,X,Y);a[h*3//4:]=126+((x+y[h*3//4:])%2)/scale
  if m==2:
   a[h//2:]=110+12*X
   if s in [1,2]:a[:,w//2:]+=noise[:,w//2:]*(1 if s==1 else .35)
  if m==3:
   if s==0:a[:]=126+np.where(Y<.55,stripe,(y//widths)%2*2-1)*np.where(Y<.3,30,90)
   if s==1:a[:]=126+90*np.sin(np.pi*x*X*.5);a[h//2:]=126+90*np.sin(.001*((x-w//2)**2+(y[h//2:]-3*h//4)**2))
   if s==2:a[:]=np.where(x>w/2+(y-h/2)*math.tan(math.radians(5)),215,36)
  if m==4:
   if s<2:a[:]=np.where((x>w*.5+(y-h*.5)*(.3 if s else 0))^(Y>.55),210,40)
   if s==2:a[:]=np.where(((X-.5)**2+(Y-.5)**2<.04)|(abs(x-w//6)<3),220,38)
   if s==3:u[:]=128+stripe*60
  if m in [3,4,19] and (s==3 or m==19):
   im=Image.new('L',(w,h),40);d=ImageDraw.Draw(im)
   for j,z in enumerate([12,20,36,56]):
    try:font=ImageFont.truetype('DejaVuSans.ttf',max(10,z*h//720))
    except OSError:font=ImageFont.load_default()
    d.text((w//10,h*(j+1)//6),'VideoBench   AB 012345   / | +',fill=218,font=font)
   d.ellipse((w*.7,h*.25,w*.9,h*.7),outline=210,width=2)
   for k in range(12):d.line((w*.65+k*5,h*.65,w*.78+k*5,h*.92),fill=210,width=1)
   a[:]=np.asarray(im)
   if m==19 and s==2:a[:,:w//6]=128+noise[:,:w//6]
  if m==5:
   if s==0:a[:]=16+np.floor(Y*3)*82+52*X
   if s==1:a[:]=30+150*np.hypot(X-.5,Y-.5)
   if s==2:u[:]=70+115*X;v[:]=92+70*Y
   if s==3:a[:]=20+125*X;a[h//2:]+=noise[h//2:]/100
  if m==6:
   u[:]=128+55*(stripe if s!=1 else np.sign(X-Y));v[:]=128+55*((y//widths)%2*2-1)
   if s==2:a[:]=128+30*stripe;u[h//2:]=np.roll(u[h//2:],1,1)
   if s==3:u[h//2:]=128;v[h//2:]=128
  if m==7:
   if s==0:
    for j,z in enumerate([1,2,4,8]):
     start=w*j//4;stop=w*(j+1)//4;a[:,start:stop]+=noise[y//z,x[:,start:stop]//z]
   if s==1:a[:]+=25*np.sin(x*.8+3*np.cos(y*.04))+24*np.sin(y*1.3)+noise*.25
   if s==2:a[:,:w//2]+=noise[:,:w//2]*.12
   if s==3:a[:]+=noise
  if m==9:a[:]=50+70*np.floor(X*3)
  if m==11:a[h//3:2*h//3,w//3:2*w//3]+=noise[h//3:2*h//3,w//3:2*w//3]*.7
  if m==13:
   for k in [0,2,5,10]:a[[k,-k-1],:]=225;a[:,[k,-k-1]]=225
   a[:,w//2]=a[h//2,:]=16
   if s==1:a[::32,:]=a[:,::32]=32;a[np.abs(np.hypot(x-w//2,y-h//2)-h*.33)<1.5]=220
   if s==2:a[h//6:5*h//6]=126+stripe*95
   for j,(xx,yy) in enumerate([(15,15),(w-55,15),(15,h-55),(w-55,h-55)]):a[yy:yy+40,xx:xx+40]=40+50*j
  if m==16:
   a[:]=16+(x+y)%220;u[:]=40+x%170;v[:]=210-y%170
   if s==1:a[:]=np.array([16,16+1/scale,128,235-1/scale,235])[x*5//w]
  if m in [10,12,14,17,18]:a.fill(46)
  base=code(a)
  def chroma(arr):
   ch,cw=shapes[1]
   if ch!=h:arr=(arr[::2]+arr[1::2])*.5
   if cw!=w:arr=(arr[:,::2]+arr[:,1::2])*.5
   return code(arr,True)
  U,V=chroma(u),chroma(v)
  tex=code(128+noise);bright=int(code(212.));dark=int(code(38.))
  for n in range(first,end):
   i=n-first;t=i/f;L=base.copy();C,D=U,V
   if m==2 and s==3:
    k=int(t*w/4);L[:,k:k+w//6]=tex[:,k:k+w//6]
   if m==5 and s==3:L=code(a+64*t/4)
   if m==6 and s==3:C=np.roll(U,i,1);D=np.roll(V,i,0)
   if (m==7 and s==3) or (m==19 and s and (s!=3 or t<2)):L=np.roll(base,int(t*w*.125),1)
   if m==9:
    if s==2:
     for k,hz in enumerate([1,2,5]):L[h//3:2*h//3,k*w//3:(k+1)*w//3]=int(code(118+10*math.sin(t*hz*math.tau)))
    if s in [1,3]:
     k=int((min(3,t) if s==3 else t)*(w-w//8)/5);L[h//3:2*h//3,k:k+w//8]=tex[h//3:2*h//3,:w//8] if s==3 else bright
   if m==11:
    b=[int(t%4>=2),abs(math.sin(t*math.pi/4)),int(t<4),int(2<t<4)][s];k=int(b*w)
    if k:
     for z in [slice(0,h//3),slice(2*h//3,h)]:L[z,:k]=np.roll(tex[z,:k],int(t*w*2) if s==2 else 0,1)
   if m in [10,12,14,17]:
    if m==12 and s==1:L.fill(dark if int(t)%2 else bright)
    for j in range(4):
     dx=round(t*w*.27) if s!=1 else i*(1<<j)
     if m==10 and s>=2:dx=i//3 if s==2 else 0
     if m==17 and s==2:
      if t>=3:continue
      dx=int((min(t,1,3-t))*w*.6)
     k=dx%(w-w//14);row=(j+1)*h//6
     L[row:row+h//10,k:k+w//14]=dark if m==12 and s==1 and int(t)%2==0 else bright
    if m==17 and s==3:L[:,w//3:w//2]=int(code(112.))
   if m==16 and s==2:L[:4]=lo+n%(hi-lo+1)
   if m==18:
    xx,yy,bw,bh,r=box(p,n)
    if s==2:L=np.roll(tex,-i,1)
    tile=tex[:bh,:bw]
    if r:
     sy,sx=np.ogrid[:bh,:bw];si=np.sin(r);co=np.cos(r)
     tile=tile[((sy-bh/2)*co-(sx-bw/2)*si+bh/2).astype(int)%bh,((sy-bh/2)*si+(sx-bw/2)*co+bw/2).astype(int)%bw]
    L[yy:yy+bh,xx:xx+bw]=tile
    L[yy:yy+bh:bh-1,xx:xx+bw]=bright
   if m in [10,12,14]:
    z=max(3,w//100);strip=np.repeat(np.where(markers(n),hi,lo).astype(dtype),z)
    for k in [w//12,w*7//12]:L[h//40:h//14,k:k+len(strip)]=strip
   yield L,C,D
def build(p,folder=OUT,progress=lambda *x:None):
 folder.mkdir(exist_ok=True,parents=True)
 codec=p['codec'];ext={'ffv1':'mkv','prores':'mov','vp9':'webm'}.get(codec,'mp4')
 target=folder/(p['name']+'.'+ext);meta=target.with_suffix('.json')
 if target.exists() and meta.exists():
  cached=json.loads(meta.read_text(encoding='utf-8'))
  if cached['sha256']==digest(target):return cached
 w,h=p['width'],p['height'];f=Fraction(p['rate']);m=p['id']
 enc={'avc':'libx264 -preset ultrafast -crf 10 -g 60 -bf 0','hevc':'libx265 -preset ultrafast -crf 12 -x265-params pools=2:log-level=error','ffv1':'ffv1 -level 3','av1':'libaom-av1 -cpu-used 8 -crf 14 -b:v 0','vp9':'libvpx-vp9 -cpu-used 5 -crf 12 -b:v 0','prores':'prores_ks -profile:v 3'}[codec]
 pri,trc,mat={'709':('bt709',)*3,'601':('smpte170m',)*3,'2020':('bt2020','bt2020-10','bt2020nc'),'pq':('bt2020','smpte2084','bt2020nc'),'hlg':('bt2020','arib-std-b67','bt2020nc')}[p['color']]
 cmd=['ffmpeg','-y','-v','error','-f','rawvideo','-s',f'{w}x{h}','-pix_fmt',p['fmt'] if m else 'rgba','-r',str(f),'-i','-','-an']
 if not m:cmd+=['-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p']
 if p['vfr']:cmd+=['-vf',f"settb=1/{2*f.numerator},setpts=(2*N+mod(N\\,2))*{f.denominator}",'-fps_mode','vfr','-enc_time_base',f'1:{2*f.numerator}']
 vf=f"setparams=range={p['range']}:color_primaries={pri}:color_trc={trc}:colorspace={mat}"
 if '-vf' in cmd:cmd[cmd.index('-vf')+1]+=','+vf
 else:cmd+=['-vf',vf]
 cmd+=['-color_primaries',pri,'-color_trc',trc,'-colorspace',mat,'-color_range',p['range'],'-c:v',*enc.split(),'-threads','3','-pix_fmt',p['fmt']]
 with tempfile.TemporaryDirectory(dir=folder) as tmp:
  file=Path(tmp)/target.name
  if not m:
   from easy import easyframes
   it=easyframes(p)
  else:it=frames(p)
  with sp.Popen(cmd+[str(file)],stdin=sp.PIPE) as proc:
   for n,planes in enumerate(it):
    if n%10==0:progress(n/p['frames']*.96,'描画中')
    for plane in planes:proc.stdin.write(memoryview(np.ascontiguousarray(plane)).cast('B') if m else plane)
   proc.stdin.close()
   if proc.wait():raise RuntimeError('エンコード失敗')
  stream,rows=probe(file);tb=Fraction(stream['time_base'])
  if len(rows)!=p['frames'] or (stream['width'],stream['height'])!=(w,h):raise ValueError('フレーム数または寸法の不一致')
  for j,r in enumerate(rows):
   if abs(int(r['best_effort_timestamp'])*tb-(j+(.5 if p['vfr'] and j%2 else 0))/float(f))>float(tb)*1.01:raise ValueError('PTS error '+str(j))
  if codec=='avc' and any(stream.get(k)!=v for k,v in [('color_primaries',pri),('color_transfer',trc),('color_space',mat),('color_range',p['range'])]):raise ValueError('色タグが生成条件と一致しません')
  if layout(stream['pix_fmt'],w,h)!=layout(p['fmt'],w,h):raise ValueError('出力形式が異なります')
  p=dict(p,file=file.name,sha256=digest(file),size=file.stat().st_size,stream=stream,truth={'idFrames':m in (10,12,14),'widths':[1,2,3,4,8,16,32,8],'pts':'(n + 0.5*(n%2))/fps' if p['vfr'] else 'n/fps','roiUnit':'px, xywh','generator':digest(Path(__file__))})
  file.replace(target);meta.write_text(json.dumps(p,ensure_ascii=False,indent=2),encoding='utf-8')
  return p
if __name__=='__main__':
 import sys
 for i in map(int,sys.argv[1:]):
  p=build(make(i,'1920x1080','30'));print(p['file'],p['size'],flush=True)
