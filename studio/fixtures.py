"""Build repeatable FFV1 controls and binary fixtures separately from user masters."""
import argparse
from metrics import *
def variant(p,A,last,n,level):
 m=p['id'];Y,U,V=[a.copy() for a in A];h,w=Y.shape
 if not level:return A
 def adjust(a,d):return np.clip(a.astype('f')+d,0,255).round().astype('u1')
 if m in (1,15,16):Y=adjust(Y,level)
 if m==2:Y=adjust(Y,level*((np.arange(w)//8)%2))
 if m in (3,7):
  for _ in range(level):Y=adjust(Y,(np.roll(Y,1,1).astype('f')+np.roll(Y,-1,1)-2*Y.astype('f'))*.22)
 if m==4:Y=adjust(Y,(Y.astype('f')-np.roll(Y,1,1))*.05*level)
 if m==5:Y=Y//(2*level)*(2*level)
 if m==6:U=adjust(U,(np.roll(U,1,1).astype('f')-U)*(.1*level))
 if m==8:Y[Y<=16+level]=16;Y[Y>=235-level]=235
 if m==9:Y=adjust(Y,level*(n%2))
 if m==10 and n%12 in range(1,1+level):return last
 if m==11 and (n//10)%2:Y=adjust(Y,(Y.astype('f')-128)*(.05*level))
 if m==13:Y=np.roll(Y,level,axis=1)
 if m==17 and n:Y=adjust(Y,(last[0].astype('f')-Y)*.1*level)
 if m==18:
  x,y,bw,bh,_=box(p,n);r=np.s_[y+2:y+bh-2,x:x+bw];Y[r]=np.roll(Y[r],level,axis=1)
 if m==19:
  edge=abs(high(Y.astype('f')))>30
  Y[1:-1,1:-1]=adjust(Y[1:-1,1:-1],(np.roll(edge,1,1)&~edge)*level*(1 if n%2 else -1))
 return Y,U,V
def create(m,folder):
 p=build(make(m,'320x180','10',codec='ffv1'),folder)
 base=folder/p['file'];report={}
 for level in (1,2,4):
  file=folder/f'M{m:02}_level{level}.mkv'
  cmd=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','yuv420p','-s','320x180','-r','10','-i','-','-c:v','ffv1','-threads','1']
  if m==12:cmd+=['-vf',f'setpts=PTS+{level}','-fps_mode','passthrough']
  if m==14:cmd+=['-vf',f'setpts=PTS*{1+level/10}','-fps_mode','passthrough']
  if m==15:cmd+=['-vf','setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=smpte170m']
  cmd+=['-colorspace','smpte170m' if m==15 else 'bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',str(file)]
  with sp.Popen(cmd,stdin=sp.PIPE) as proc:
   last=None
   for n,A in enumerate(frames(p)):
    B=variant(p,A,last,n,level)
    for plane in B:proc.stdin.write(plane.tobytes())
    last=B if m==10 else A
   proc.stdin.close()
   if proc.wait():raise RuntimeError('FFV1 error')
  r=compare(p,file,folder=folder);report[level]=dict(summary=r['summary'],stats=r['stats'],sha256=r['outputHash'])
  if m==12:assert r['summary']['全編 未対応']==level
  if m==14:assert r['summary']['全編 未対応']>0
  if m==15:assert r['summary']['色タグ不一致']>0
  if m==10:assert r['summary']['同一ID連続']>0
  if m==17:assert r['stats']['前フレーム混合推定 %']['mean']>0
  if m==18:assert r['stats']['追従ずれ px']['mean']>0
  if m==19:assert r['stats']['輪郭帯 2px RMS']['max']>0
 if m==16:
  packed=b''.join(x.tobytes() for a in frames(p) for x in a)
  for tag,buf in [('correct',packed),('short',packed[:-1]),('extra',packed+b'\0')]:
   f=folder/('M16_'+tag+'.yuv');f.write_bytes(buf)
   a=inspect_raw(p,f,lambda *a:None,folder)
   assert (a['status']=='RAW測定済み')==(tag=='correct')
 (folder/f'M{m:02}_measurements.json').write_text(dumps(report),encoding='utf-8')
 print(m,'OK',flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--item',type=int,choices=range(1,20));parser.add_argument('--folder',type=Path,default=ROOT/'calibration')
 args=parser.parse_args()
 for m in [args.item] if args.item else range(1,20):create(m,args.folder)
