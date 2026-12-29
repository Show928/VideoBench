"""Measurements in native code units. No perceptual score is inferred."""
from material import *
from contextlib import closing
import itertools
def raw(p,s):
 w,h=s['width'],s['height'];fmt=s['pix_fmt'];sh,b=layout(fmt,w,h)
 dt=np.dtype('u1' if b==8 else '<u2');lengths=[a*c*dt.itemsize for a,c in sh]
 cmd=['ffmpeg','-nostdin','-v','error','-xerror','-threads','3','-noautorotate','-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,avi,mpegts,flv,asf,ogg,nut,h264,hevc','-i',str(p),'-map','0:v:0','-fps_mode','passthrough','-pix_fmt',fmt,'-threads','1','-f','rawvideo','-']
 proc=sp.Popen(cmd,stdout=sp.PIPE)
 try:
  while True:
   buf=proc.stdout.read(sum(lengths))
   if not buf:break
   if len(buf)!=sum(lengths):raise ValueError('RAWの末尾が不完全です')
   yield tuple(np.frombuffer(buf,dt,count=z//dt.itemsize,offset=sum(lengths[:i])).reshape(sh[i]) for i,z in enumerate(lengths))
  if proc.wait():raise ValueError('復号失敗')
 finally:
  if proc.poll() is None:proc.kill()
  proc.stdout.close()
  proc.wait()
def idread(im):
 h,w=im.shape;z=max(3,w//100);valid=[]
 for k in [w//12,w*7//12]:
  line=im[h//25,k+z//2:k+26*z:z].astype(float);l,r=line[:2]
  if r-l<60:continue
  norm=(line-l)/(r-l)
  if min(abs(norm-.5))<.2:continue
  v=sum(1<<i for i in range(20) if norm[i+2]>.5)
  if list(norm>.5)==markers(v):valid.append(v)
 if len(set(valid))==1:return valid[0]
def avg(a):return float(np.mean(a,dtype='f8')) if np.size(a) else None
def rms(a):return math.sqrt(avg(a*a)) if a.size else None
def pct(b,a):return 100*b/a if a>1e-7 else None
def energy(a):return avg(abs(np.diff(a,axis=1)))+avg(abs(np.diff(a,axis=0)))
def high(a):
 z=a[1:-1,1:-1];return 4*z-a[:-2,1:-1]-a[2:,1:-1]-a[1:-1,:-2]-a[1:-1,2:]
def shift(a,b):
 # Phase correlation, signed shift in native pixel units.
 if a.std()<1 or b.std()<1:return None
 c=np.fft.rfft2(b-b.mean())*np.fft.rfft2(a-a.mean()).conj()
 r=np.fft.irfft2(c/np.maximum(abs(c),1e-9),s=a.shape,axes=(0,1))
 y,x=np.unravel_index(np.argmax(r),r.shape)
 if r[y,x]<.05:return None
 vals=[]
 for j,k in enumerate([y,x]):
  l,cen,rt=[r[(y+t)%len(a),x] if not j else r[y,(x+t)%a.shape[1]] for t in [-1,0,1]]
  vals.append(float(k-(a.shape[j] if k>a.shape[j]/2 else 0)+.5*(rt-l)/max(2*cen-l-rt,1e-10)))
 return vals[::-1]
def sfr(a):
 h,w=a.shape
 j=np.arange(h)[:,None];center=w/2+(j-h/2)*math.tan(math.radians(5))
 k=np.arange(-16,17)[None,:]+np.floor(center).astype(int)
 if np.any(k<0) or np.any(k>=w):return {}
 idx=np.rint((k-center)*4).astype(int)+68
 sums=np.bincount(idx.ravel(),a[j,k].ravel(),minlength=137);counts=np.bincount(idx.ravel(),minlength=137)
 if not np.all(counts[6:-6]):return {}
 lsf=np.diff((sums[6:-6]/counts[6:-6])); spec=abs(np.fft.rfft(lsf*np.hamming(len(lsf)),1024))
 if spec[0]<1:return {}
 r={}
 for cut in [50,10]:
  hits=np.flatnonzero(spec[:129]/spec[0]<cut/100)
  r['MTF%d (cy/px)'%cut]=float(hits[0]/256) if hits.size else None
 return r
def measure(p,n,A,B,prev):
 m=p['id'];s=int(np.searchsorted(p['bounds'][1:],n,side='right'));h,w=A[0].shape
 unit=2**(p['bits']-8);d={};y,x=0,0
 if m==11:y,x=h//3,w//3
 if m==18:x,y,bw,bh,_=box(p,n)
 if m in [10,12,14]:y=h//10
 roi=np.s_[y:y+bh,x:x+bw] if m==18 else np.s_[y:2*y,x:2*x] if m==11 else np.s_[y:,:]
 a,b=[t[0][roi].astype('f') for t in (A,B)];e=b-a
 d['Y MAE']=avg(abs(e));d['Y RMSE']=rms(e)
 if m in [1,15,16,8]:
  for j,label in enumerate(['Y','Cb','Cr']):
   delta=B[j].astype('f')-A[j];mae=avg(abs(delta));rmse=rms(delta)
   d.update({label+' MAE':mae,label+' RMSE':rmse,label+' 最大差':float(abs(delta).max()),label+' 一致率 %':100*avg(delta==0),label+' PSNR dB':20*math.log10((2**p['bits']-1)/rmse) if rmse else None})
   if m==16:d[label+' 格納範囲外']=int((B[j]>=2**p['bits']).sum())
   if m==8:
    lo,hi=(16*unit,(235 if j==0 else 240)*unit) if p['range']=='tv' else (0,256*unit-1)
    mask=(A[j]>lo)&(A[j]<hi)
    for k,clip in [('下端',B[j]<=lo),('上端',B[j]>=hi)]:
     d[label+k+' %']=pct(int((clip&mask).sum()),int(mask.sum()))
     d[label+k+' 消失段階']=int(np.unique(A[j][clip&mask]).size)
 if m==2:
  for axis in [0,1]:
   diff=abs(np.diff(e,axis=axis)).mean(axis=1-axis);total=diff.sum(dtype='f8')
   for period in (8,16,32,64):
    values=[]
    for i in range(period):
     v=diff[i::period];values.append(avg(v)-(total-v.sum(dtype='f8'))/(len(diff)-len(v)))
    label=('横境界','縦境界')[axis]+str(period)
    d[label+' 超過量']=max(values);d[label+' 位相 px']=(int(np.argmax(values))+1)%period
 if m==3:
  d['エッジ保持 %']=pct(energy(b),energy(a))
  if s==0:
   for i,width in enumerate([1,2,3,4,8,16,32]):
    for k,yy in [('縦',h//3),('横',h*2//3)]:
     sel=np.s_[yy:yy+h//4,i*w//8:(i+1)*w//8]
     d[k+str(width)+'px 保持 %']=pct(float(b[sel].std()),float(a[sel].std()))
  if s==2:d.update(sfr(b));d.update({'基準 '+k:v for k,v in sfr(a).items()})
 if m==4:
  vals=[]
  for mat in (a,b):
   low,highv=np.percentile(a[::4,::4],[1,99])
   vals.append((max(0,mat.max()-highv),max(0,low-mat.min())))
  for i,k in enumerate(['上','下']):d[k+'側超過 %']=pct(max(0,vals[1][i]-vals[0][i]),highv-low)
  if s<2:
   mid=w//2+((np.arange(h)-h*.5)*(.3 if s else 0)).astype(int)
   yy=np.arange(h)
   ok=(mid>17)&(mid<w-17)
   for distance in (1,2,4,8,16):d[f'{distance}px 残差']=avg(abs(e[yy[ok],mid[ok]+distance]))
 if m==5:
  for k,z in [('基準',a),('出力',b)]:
   lines=z[::max(1,h//32)];dif=abs(np.diff(lines,axis=1))
   d[k+' 段階数']=avg([np.unique(l).size for l in lines]);d[k+' 最大段差']=float(dif.max())
   d[k+' 平均連続長 px']=lines.size/(len(lines)+np.count_nonzero(dif))
  d['消失段階数']=max(0,d['基準 段階数']-d['出力 段階数'])
 if m==6:
  for j,k in [(1,'Cb'),(2,'Cr')]:
   aa,bb=[v[j].astype('f') for v in (A,B)]
   for axis in [0,1]:
    func=lambda z:avg(abs(np.diff(z,axis=axis)))
    d[k+(' 垂直',' 水平')[axis]+' 保持 %']=pct(func(bb),func(aa))
   d[k+' MAE']=avg(abs(bb-aa))
   for i,width in enumerate([1,2,3,4,8,16,32]):
    r=np.s_[:,aa.shape[1]*i//8:aa.shape[1]*(i+1)//8]
    d[k+str(width)+'px 変調 %']=pct(float(bb[r].std()),float(aa[r].std()))
   if s==1:
    for zz,lab in [(aa,'基準'),(bb,'出力')]:
     profile=np.abs(np.diff(zz,axis=1));d[k+lab+' 位置 px']=avg(np.argmax(profile,axis=1))*w/aa.shape[1]
     d[k+lab+' 幅 px']=avg((profile>unit*4).sum(axis=1))*w/aa.shape[1]
 if m==7:
  for i in (1,2,4,8):
   aa,bb=high(a[::i,::i]),high(b[::i,::i])
   d[f'{i}px 高域保持 %']=pct(rms(bb),rms(aa))
   norm=rms(aa)*rms(bb);d[f'{i}px 相関']=avg(aa*bb)/norm if norm else None
 if m==9:d['平均残差']=avg(e);d['静止面残差']=avg(e[:h//4])
 if m in [10,12,14]:
  d['基準ID']=idread(A[0]);d['出力ID']=idread(B[0])
  d['番号差']=d['出力ID']-n if d['出力ID'] is not None else None
 if m==11:d['固定領域 RMSE']=rms(e)
 if m==13:
  # Correlate orthogonal projections independently to avoid huge 8K FFTs.
  def bars(mat,axis):
   profile=mat.mean(axis=axis)
   middle=len(profile)//2;idx=np.flatnonzero(profile>180*unit)
   if not len(idx) or idx[0]>=middle or idx[-1]<=middle:return None
   return int(idx[0]),int(idx[-1])
  if s==0:
   for axis,k in enumerate(['X','Y']):
    aa=bars(a,axis);bb=bars(b,axis)
    if aa and bb:
     d[k+' 外枠倍率']=(bb[1]-bb[0])/(aa[1]-aa[0])
     d[k+' 始端余白 px']=bb[0]-aa[0];d[k+' 終端余白 px']=aa[1]-bb[1]
    d[k+' 外枠不明']=int(not bb)
  mid=h//2;cx=w//2
  v=shift(a[max(0,mid-512):mid+512,max(0,cx-512):cx+512],b[max(0,mid-512):mid+512,max(0,cx-512):cx+512])
  if v:d['横ずれ px'],d['縦ずれ px']=v
  for k,strip in zip(['上','下','左','右'],[e[:12],e[-12:],e[:,:12],e[:,-12:]]):d[k+'端 MAE']=avg(abs(strip))
 if m==18:
  v=shift(a[3:-3,3:-3],b[3:-3,3:-3])
  if v:
   d['局所X px'],d['局所Y px']=v;d['追従ずれ px']=math.hypot(*v)
   if prev and prev[2] is not None:d['移動差 px/frame']=math.dist(v,prev[2])
 if prev and m in [9,10,11,17,19]:
  pa,pb,_=prev;da=a-pa;db=b-pb;de=db-da
  if m==9:d['残差変動 RMS']=rms(de)
  if m==10:d['内容停止']=int(avg(abs(db))<.1*unit) if avg(abs(da))>.25*unit else None
  if m==11:d['品質変動']=abs(rms(e)-rms(pb-pa))
  if m==17:
   den=avg(da*da);d['前フレーム混合推定 %']=-100*avg(da*e)/den if den>.001 else None
   mask=(abs(da)>unit*20);d['軌跡残差']=avg(abs(e[mask]))
  if m==19:
   edge=abs(high(a))>30*unit
   # Compensate the known horizontal translation of the contour.
   local=n-p['bounds'][s];fps=float(Fraction(p['rate']))
   def offset(j):return int(j/fps*w*.125) if s and (s!=3 or j/fps<2) else 0
   delta=high(e-np.roll(pb-pa,offset(local)-offset(local-1),axis=1));last=edge
   for k in [2,5,10]:
    for _ in range({2:2,5:3,10:5}[k]):
     src=last if _==0 else grow;grow=src.copy()
     grow[1:]|=src[:-1];grow[:-1]|=src[1:];grow[:,1:]|=src[:,:-1];grow[:,:-1]|=src[:,1:]
    mask=grow&~last;d[f'輪郭帯 {k}px RMS']=rms(delta[mask]);last=grow
   d['平坦部 RMS']=rms(delta[~last])
 return d,(a,b,v if m==18 else None) if m in [9,10,11,17,18,19] else None,e
def clockdata(s,rows):
 tb=Fraction(s['time_base']);pts=np.array([int(r['best_effort_timestamp'])*float(tb) for r in rows])
 dt=np.diff(pts);span=pts[-1]-pts[0]+int(rows[-1].get('duration',rows[-1].get('pkt_duration',0)))*float(tb)
 return pts,dict(frames=len(pts),fps=s.get('avg_frame_rate'),nominal=s.get('r_frame_rate'),timeBase=str(tb),measuredFPS=len(pts)/span if span>0 and (rows[-1].get('duration') or rows[-1].get('pkt_duration')) else None,firstPTS=pts[0],lastPTS=pts[-1],minMs=float(dt.min()*1000) if len(dt) else None,maxMs=float(dt.max()*1000) if len(dt) else None,nonIncreasing=int(sum(dt<=0)))
def compare(p,path,progress=lambda *a:None,start=0,stop=None,folder=OUT,cache=None):
 ref=folder/p['file'];m=p['id'];sha=digest(path)
 if digest(ref)!=p['sha256']:raise ValueError('基準素材が変更されています')
 sa,fa=probe(ref);sb,fb=probe(path)
 ta,ra=clockdata(sa,fa);tb,rb=clockdata(sb,fb)
 start=int(start);stop=len(ta) if stop is None else int(stop)
 if not 0<=start<stop<=len(ta):raise ValueError('選択範囲が不正です')
 if sb['width']*sb['height']>8192*4320:raise ValueError('寸法上限を超えています')
 pair={};j=0;tol=min(.24/float(Fraction(p['rate'])),max(.00001,float(Fraction(sa['time_base'])),float(Fraction(sb['time_base'])))*1.01)
 for i,t in enumerate(ta):
  while j<len(tb) and tb[j]<t-tol:j+=1
  if j<len(tb) and abs(t-tb[j])<=tol:pair[i]=j;j+=1
 dims=['width','height','sample_aspect_ratio','display_aspect_ratio','pix_fmt','color_range','color_space','color_transfer','color_primaries','chroma_location','codec_name']
 meta={k:[sa.get(k),sb.get(k)] for k in dims}
 meta['rotation']=[next((d['rotation'] for d in s.get('side_data_list',[]) if 'rotation' in d),s.get('tags',{}).get('rotate',0)) for s in (sa,sb)]
 result=dict(version='manual-1.1',profile=p,outputHash=sha,start=start,stop=stop,streams=meta,timing=[ra,rb],rows=[],summary={},coverage=0,expected=stop-start,status='未測定')
 summary=result['summary'];rows=result['rows'];freq=float(Fraction(p['rate']))
 summary.update({'全編 PTS 一致率 %':100*len(pair)/len(ta),'全編 未対応':len(ta)-len(pair),'全編 余剰':len(tb)-len(pair),'先頭差 ms':(tb[0]-ta[0])*1000,'末尾差 ms':(tb[-1]-ta[-1])*1000,'寸法一致':int(all(x==y for x,y in [meta['width'],meta['height']])),'FPS一致':int(Fraction(ra['fps'])==Fraction(rb['fps'])) if rb['fps']!='0/0' else None})
 if m==15:
  from metadata import check
  left,right=check(ref,sa),check(path,sb)
  for key in ('primaries','transfer','matrix','full'):meta['MP4 colr '+key]=[left[0].get(key),right[0].get(key)]
  summary['出力 colr 照合数']=right[1];summary['出力 colr 矛盾']=right[2]
  fields=[v for k,v in meta.items() if k.startswith('color_')]
  summary['色タグ不一致']=sum(a!=b for a,b in fields if a and b);summary['色タグ不明']=sum(not(a and b) for a,b in fields)
 try:compatible=layout(sa['pix_fmt'],sa['width'],sa['height'])==layout(sb['pix_fmt'],sb['width'],sb['height'])
 except ValueError:compatible=False
 if not summary['寸法一致'] or not compatible:
  result['status']='寸法・信号形式が異なるためストリームのみ測定';return result
 if m==1:result['histogram']={k:{} for k in ['Y','Cb','Cr']}
 if m in [10,12,14] and (len(pair)!=len(ta) or len(ta)!=len(tb)):
  seq=[]
  with closing(raw(path,sb)) as out:
   for j,planes in enumerate(out):
    current=idread(planes[0]);seq.append([j,float(tb[j]),current]);progress(.2*j/len(tb),'出力連番の確認')
  result['outputIds']=seq
  summary['全出力 ID読取不能']=sum(z[2] is None for z in seq)
  summary['全出力 同一ID連続']=sum(x[2]==y[2] and x[2] is not None for x,y in zip(seq,seq[1:]))
 prev=None;worst=-1;prior=None;resume=start
 if cache and cache.exists():
  old=json.loads(cache.read_text(encoding='utf-8'))
  if old.get('version')==result['version'] and old['outputHash']==sha and old['profile']['sha256']==p['sha256'] and old['start']==start and old['stop']==stop:
   rows.extend(old['rows']);resume=rows[-1]['n']+1 if rows else start
   if m==1:result['histogram']=old['histogram']
   if old.get('peak'):result['peak']=old['peak'];worst=old['peak']['mae']
 with closing(raw(ref,sa)) as refiter,closing(raw(path,sb)) as outiter:
  outidx=-1
  for i,A in enumerate(refiter):
   if i>=stop:break
   if i<resume-1 or (i<start and start==resume):continue
   if i%5==0:progress(.2+.79*(i-start)/(stop-start),'信号比較 '+str(i+1)+' / '+str(stop))
   if i not in pair:prev=None;continue
   while outidx<pair[i]:
    B=next(outiter,None);outidx+=1
    if B is None:raise ValueError('復号フレーム不足')
   if prior!=pair[i]-1 or i in p['bounds']:prev=None
   prior=pair[i]
   d,prev,e=measure(p,i,A,B,prev)
   if i<resume:continue
   if m==1:
    for j,k in enumerate(['Y','Cb','Cr']):
     counts=np.bincount((B[j].astype('i4')-A[j]+4096).ravel())
     hist=result['histogram'][k]
     for z in np.flatnonzero(counts):hist[str(z-4096)]=hist.get(str(z-4096),0)+int(counts[z])
   if d['Y MAE']>worst:
    worst=d['Y MAE'];grid=[[avg(abs(t)) for t in np.array_split(b,12,axis=1)] for b in np.array_split(e,7)]
    result['peak']=dict(n=i,mae=worst,grid=grid)
   rows.append(dict(n=i,output=outidx,scene=int(np.searchsorted(p['bounds'][1:],i,side='right')),pts=ta[i],**{'PTS差 ms':1000*(tb[outidx]-ta[i]),**d}))
   if cache and len(rows)%100==0:
    tmp=cache.with_suffix('.tmp');tmp.write_text(dumps(result),encoding='utf-8');tmp.replace(cache)
 if rows:
  result['sceneStats']=[]
  for j,name in enumerate(p['scenes']):
   subset=[r for r in rows if r['scene']==j]
   result['sceneStats'].append(dict(scene=name,count=len(subset),mae=avg([r['Y MAE'] for r in subset])))
 result['coverage']=len(rows);result['status']='測定済み' if len(rows)==stop-start and len(tb)==len(ta) else '一部測定' if rows else 'PTS一致なし'
 if cache:cache.unlink(missing_ok=True)
 def values(k):return [r[k] for r in rows if r.get(k) is not None]
 result['stats']={k:dict(mean=avg(v),min=min(v),max=max(v),count=len(v)) for k in dict.fromkeys(k for r in rows for k in r) if (v:=values(k)) and k not in ['n','output','pts','scene']}
 if m==1:
  for k,hist in result['histogram'].items():
   if hist:
    mse=sum(int(key)**2*value for key,value in hist.items())/sum(hist.values())
    summary[k+' PSNR dB']=10*math.log10((2**p['bits']-1)**2/mse) if mse>0 else '∞'
 if m in [10,12,14]:
  ids=[r['出力ID'] for r in rows];diff=[b-a for a,b in zip(ids,ids[1:]) if a!=None and b!=None]
  summary.update({'番号読取不能':ids.count(None),'番号不一致':sum(v!=0 for v in values('番号差')),'同一ID連続':diff.count(0),'ID逆行':sum(z<0 for z in diff),'ID飛び':sum(z>1 for z in diff)})
  if m==10:
   runs=[len(list(g)) for k,g in itertools.groupby(r.get('内容停止') for r in rows) if k==1]
   summary['停止率 %']=pct(sum(runs),len(values('内容停止')));summary['最長停止 ms']=1000*max(runs,default=0)/freq
 if m==9 and len(rows)>2 and len(rows)==stop-start:
  sig=np.array(values('平均残差'));spec=abs(np.fft.rfft(sig-sig.mean()))
  summary['残差ピーク間']=float(np.ptp(sig));summary['主周波数 Hz']=float((np.argmax(spec[1:])+1)*freq/len(sig)) if spec[1:].max()>1e-6 else None
 if m==11 and rows and len(rows)==stop-start:
  vals=values('固定領域 RMSE');summary['変動幅']=max(vals)-min(vals)
  base=avg(vals[:max(1,int(freq))]);peak=int(np.argmax(vals))
  summary['ピーク後回復 秒']=next(((i-peak)/freq for i in range(peak,len(vals)) if vals[i]<=base*1.1+.01),None)
 if m==18:
  summary['積算移動差 px']=sum(values('移動差 px/frame')) if values('移動差 px/frame') else None
  summary['有効追従フレーム']=len(values('追従ずれ px'))
 if m==17:
  lengths=[len(list(g)) for k,g in itertools.groupby((r.get('前フレーム混合推定 %') or 0)>1 for r in rows) if k]
  summary['混合兆候 最長 ms']=1000*max(lengths,default=0)/freq
 return result
def dumps(x):return json.dumps(x,ensure_ascii=False,allow_nan=False,default=lambda v:v.item())
def inspect_raw(p,path,progress,folder=OUT):
 sh,b=layout(p['fmt'],p['width'],p['height']);dt=np.dtype('u1' if b==8 else '<u2')
 each=sum(h*w for h,w in sh)*dt.itemsize;size=path.stat().st_size;cnt=size//each
 end=min(cnt,p['frames']);rows=[]
 with path.open('rb') as f,closing(raw(folder/p['file'],p['stream'])) as it:
  for n in range(end):
   progress(n/max(end,1),'RAW 信号比較')
   B=tuple(np.fromfile(f,dtype=dt,count=h*w).reshape(h,w) for h,w in sh)
   d,_,_=measure(p,n,next(it),B,None);rows.append(dict(n=n,**d))
 return dict(version='raw-1',start=0,stop=p['frames'],status='RAW長不一致' if size!=each*p['frames'] else 'RAW測定済み',coverage=end,expected=p['frames'],rows=rows,profile=p,outputHash=digest(path),summary={'期待バイト数':each*p['frames'],'実バイト数':size,'完全フレーム数':cnt,'余剰バイト':size%each},stats={k:dict(mean=avg(v),min=min(v),max=max(v),count=len(v)) for k in (rows[0] if rows else []) if k!='n' and (v:=[r[k] for r in rows if r[k]!=None])})
