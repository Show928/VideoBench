from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'studio'))
from material import *
manual=easy=0
for size in SIZES:
 for rate in RATES:
  for i in range(1,20):
   p=make(i,size,rate)
   assert p['bounds'][0]==0 and p['bounds'][-1]==p['frames']
   assert all(a<b for a,b in zip(p['bounds'],p['bounds'][1:]))
   assert abs(Fraction(p['frames'])/Fraction(rate)-DUR[i])<=1/Fraction(rate)/2
  manual+=1
  try:p=make(0,size,rate)
  except ValueError:continue
  assert len(p['bounds'])==17 and p['frames']==p['bounds'][-1]
  easy+=1
assert (manual,easy)==(276,60)
assert make(14,'1080x1920','59.9')['rate']=='599/10'
print(manual,'manual profiles x 19 items,',easy,'easy profiles: settings and frame plans OK')
