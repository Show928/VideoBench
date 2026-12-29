"""Optional reusable signal and ground-truth files for cross-checks."""
from metrics import *
import argparse
def truth(p):
 f=Fraction(p['rate']);w,h=p['width'],p['height'];m=p['id']
 for n in range(p['frames']):
  seg=int(np.searchsorted(p['bounds'][1:],n,side='right'))
  pts=Fraction(2*n+(n%2 if p['vfr'] else 0),2)/f
  r=dict(frame=n,pts=str(pts),scene=seg,localFrame=n-p['bounds'][seg])
  if m in (10,12,14):r['cells']=markers(n)
  if m==18:r['xywhRotation']=box(p,n)
  if m==19:r['shiftX']=int(r['localFrame']/float(f)*w*.125) if seg and (seg!=3 or r['localFrame']<2*f) else 0
  if m==17:r['motion']=('constant','lanes','stop','occlusion')[seg]
  yield r
def export(p,folder,mode):
 folder.mkdir(parents=True,exist_ok=True)
 path=folder/(p['name']+'.'+mode)
 if mode=='truth':
  with path.with_suffix('.jsonl').open('x',encoding='utf8') as out:
   for t in truth(p):out.write(dumps(t)+'\n')
  return
 if mode=='master' and p['id']==0:raise ValueError('easy版はdecodeのみ対応')
 size=sum(int(np.prod(x)) for x in layout(p['fmt'],p['width'],p['height'])[0])*(1+(p['bits']>8))*p['frames']
 if size>__import__('shutil').disk_usage(folder).free:raise ValueError(f'必要な空き容量 {size} bytes')
 video=OUT/p['file']
 if digest(video)!=p['sha256']:raise ValueError('基準素材が変更されています')
 source=raw(video,p['stream']) if mode=='decode' else frames(p)
 if mode=="master" and p["truth"].get("currentGenerator",p["truth"]["generator"])!=digest(Path(__file__).with_name('material.py')):
  print('描画器のファイル版が異なります。生成結果は現行描画器による理論値です。')
 with path.open('xb') as out:
  for planes in source:
   for plane in planes:out.write(plane.tobytes())
 if path.stat().st_size!=size:raise ValueError('長さが一致しません')
 dest=Path(str(path)+'.yuv')
 if dest.exists():raise FileExistsError(dest)
 path.rename(dest)
 Path(str(dest)+'.json').write_text(dumps(dict(profile=p,kind=mode,length=size,sha256=digest(dest),generator=digest(Path(__file__).with_name('material.py')))),encoding='utf8')
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('manifest',type=Path);a.add_argument('mode',choices=('decode','master','truth'));a.add_argument('--folder',type=Path,default=ROOT/'signals')
 opt=a.parse_args();export(json.loads(opt.manifest.read_text(encoding='utf-8')),opt.folder,opt.mode)
