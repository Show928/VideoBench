"""Run all scene paths on small native fixtures, plus encoded PTS and negative controls."""
import sys, tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'studio'))
from metrics import *
def corrupt(m,a,n,k):
 A=[v.copy() for v in a];y=A[0].astype('f');h,w=y.shape
 if m in [1,15,16]:y+=k
 if m==2:y+=k*((np.arange(w)//8)%2)
 if m in [3,7]:y=(1-.1*k)*y+.1*k*np.roll(y,1,axis=1)
 if m==4:y+=(y-np.roll(y,1,axis=1))*.05*k
 if m==5:y=np.floor(y/(2*k))*2*k
 if m==6:A[1]=((1-.1*k)*A[1]+.1*k*np.roll(A[1],1,axis=1)).astype('u1')
 if m==8:y[y<16+k]=16
 if m in [9,11]:y+=k*(n%2)
 if m in [10,12,14]:
  z=max(3,w//100)
  for x in [w//12,w*7//12]:y[h//40:h//14,x:x+26*z]=np.repeat(np.where(markers(n+k),235,16),z)
 if m in [13,18]:y=np.roll(y,k,axis=1)
 if m==19:y[1:-1,1:-1]+=k*(abs(high(y))>40)*(n%2)
 A[0]=y.clip(0,255).astype('u1')
 return A
def run():
 with tempfile.TemporaryDirectory() as tmp:
  folder=Path(tmp)
  for m in range(1,20):
   p=build(make(m,'320x180','5',codec='ffv1'),folder)
   report=compare(p,folder/p['file'],folder=folder)
   assert len(report['rows'])==p['frames'] and report['stats']['Y MAE']['max']==0
   dumps(report)
   if m in (10,12,14):assert not report['summary']['番号読取不能']
   vals=[]
   for k in [1,2,4]:
    it=frames(p);a=next(it);b=next(it)
    x=corrupt(m,a,0,k);y=corrupt(m,b,1,k)
    if m==17:y[0][:]=np.rint((1-k*.1)*b[0]+k*.1*a[0])
    _,pr,_=measure(p,0,a,x,None);d,_,_=measure(p,1,b,y,pr)
    field={2:'縦境界8 超過量',4:'上側超過 %',6:'Cb MAE',8:'Y下端 %',9:'残差変動 RMS',10:'番号差',11:'品質変動',12:'番号差',13:'横ずれ px',14:'番号差',17:'前フレーム混合推定 %',18:'追従ずれ px',19:'輪郭帯 2px RMS'}.get(m,'Y MAE')
    vals.append(d[field])
   print(m,field,vals,flush=True)
   assert all(x is not None for x in vals) and vals[-1]>vals[0],(m,vals)
  for fmt in ['yuv420p10le','yuv422p','yuv444p12le']:
   p=build(make(16,'320x180','5',fmt,codec='ffv1'),folder);assert compare(p,folder/p['file'],folder=folder)['stats']['Y MAE']['mean']==0
  for rate,vfr in [('60000/1001',False),('30',True)]:
   p=build(make(14,'320x180',rate,vfr=vfr),folder)
   r=compare(p,folder/p['file'],folder=folder,start=1,stop=4)
   assert r['coverage']==3 and not r['summary']['番号不一致']
   print(rate,vfr,r['timing'][0],flush=True)
if __name__=='__main__':run()
