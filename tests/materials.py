from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'studio'))
from metrics import *
for path in sorted(OUT.glob('M*.json')):
 p=json.loads(path.read_text(encoding='utf-8'));file=OUT/p['file'];assert digest(file)==p['sha256']
 s,rs=probe(file);assert len(rs)==p['frames'];ts,r=clockdata(s,rs)
 assert not r['nonIncreasing'] and max(abs(ts-np.arange(len(ts))/float(Fraction(p['rate']))))<.00001
 firsts=set(p['bounds'][:-1]);prev=None
 for n,A in enumerate(raw(file,s)):
  if p['id'] in [10,12,14]:assert idread(A[0])==n,(n,p['id'])
  if p['id']==0:assert sum(int(v>128)<<(15-j) for j,v in enumerate(A[0][48,p['width']//2+16:p['width']//2+512:32]))==n
  elif n in firsts or n-1 in firsts:
   d,prev,e=measure(p,n,A,A,None if n in firsts else prev);assert d['Y MAE']==0;dumps(d)
 assert n+1==p['frames']
 print(file.name,n+1,'pass',flush=True)
