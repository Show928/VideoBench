"""Read ISO BMFF visual sample colour info independently of ffprobe."""
import struct
def colr(path):
 def boxes(f,begin,end):
  at=begin
  for _ in range(8192):
   if at+8>end:return
   f.seek(at);length,kind=struct.unpack('>I4s',f.read(8));offset=8
   if length==1:length=struct.unpack('>Q',f.read(8))[0];offset=16
   if length==0:length=end-at
   if length<offset or at+length>end:return
   yield kind,at+offset,at+length
   at+=length
 def descend(f,begin,end,depth):
  names=(b'moov',b'trak',b'mdia',b'minf',b'stbl',b'stsd')
  for kind,a,b in boxes(f,begin,end):
   if depth<len(names):
    if kind!=names[depth]:continue
    value=descend(f,a+8*(kind==b'stsd'),b,depth+1)
    if value:return value
   elif depth==6:
    if kind not in (b'avc1',b'avc3',b'hev1',b'hvc1',b'av01',b'vp09',b'apch',b'apcn'):continue
    value=descend(f,a+78,b,7)
    if value:return value
   elif kind==b'colr' and b-a>=10:
    f.seek(a);typ,pr,tr,ma=struct.unpack('>4sHHH',f.read(10))
    if typ not in (b'nclx',b'nclc'):continue
    full=(f.read(1)[0]>>7) if typ==b'nclx' and b-a>=11 else None
    return dict(primaries=pr,transfer=tr,matrix=ma,full=full)
 try:
  with open(path,'rb') as f:return descend(f,0,path.stat().st_size,0) or {}
 except (struct.error,IndexError,OSError):return {}
def check(file,stream):
 tags=colr(file)
 maps={'primaries':('color_primaries',{1:'bt709',6:'smpte170m',9:'bt2020'}),'transfer':('color_transfer',{1:'bt709',6:'smpte170m',13:'iec61966-2-1',14:'bt2020-10',16:'smpte2084',18:'arib-std-b67'}),'matrix':('color_space',{1:'bt709',6:'smpte170m',9:'bt2020nc'}),'full':('color_range',{0:'tv',1:'pc'})}
 checked=[stream.get(key)==lookup[tags[k]] for k,(key,lookup) in maps.items() if tags.get(k) in lookup and stream.get(key)]
 return tags,len(checked),len(checked)-sum(checked) if checked else None
