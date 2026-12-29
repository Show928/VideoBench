"""Start VideoBench on loopback. Nothing is sent to remote servers."""
import sys, os, webbrowser, threading, http.server, time, secrets, shutil, traceback, mimetypes
from pathlib import Path
from urllib.parse import urlsplit
sys.path.insert(0,str(Path(__file__).resolve().parent/'studio'))
from metrics import *
os.chdir(ROOT)
TOKEN=secrets.token_urlsafe(24)
jobs={};lock=threading.Lock()
cache=ROOT/'.cache';cache.mkdir(exist_ok=True)
def manifest(name):
 if not re.fullmatch(r'M[0-9]{2}_[a-zA-Z0-9_-]+',name):raise ValueError('素材IDが不正です')
 data=json.loads((OUT/(name+'.json')).read_text(encoding='utf-8'))
 if Path(data['file']).name!=data['file'] or data['name']!=name:raise ValueError('素材名が不正です')
 return data
def catalogue():
 return [manifest(file.stem) for file in sorted(OUT.glob('M*.json'))]
def page():
 extras=[]
 for p in catalogue():
  if p['id']==0:extras.append(dict(id=p['name'],label=f"{p['height']}p · {float(Fraction(p['rate'])):.3f} fps",file='materials/'+p['file'],size=p['size'],sha256=p['sha256'],width=p['width'],height=p['height'],fps=float(Fraction(p['rate'])),version=p['name'],transfer='BT.709',rate=p['rate']))
 return (ROOT/'index.html').read_text(encoding='utf-8').replace('/*STUDIO_CONFIG*/',f'window.studioToken="{TOKEN}";window.localEasy={dumps(extras)};')
def task(state,fn):
 def progress(value,label):
  if state.get('cancel'):raise ValueError('中断しました')
  state.update(progress=value,label=label)
 try:
  result=fn(progress);state.update(data=result,progress=1,label='完了',done=True)
 except Exception as e:
  traceback.print_exc();state.update(error=str(e) or type(e).__name__,done=True)
 finally:lock.release()
class Handler(http.server.BaseHTTPRequestHandler):
 def valid(self):
  if self.headers.get('Host')!=f'127.0.0.1:{self.server.server_port}':self.send_error(403);return False
  return True
 def send(self,data,typ='application/json; charset=utf-8',status=200):
  raw=(data if isinstance(data,str) else dumps(data)).encode()
  self.send_response(status);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY');self.end_headers();self.wfile.write(raw)
 def log_message(self,*a):pass
 def do_GET(self):
  if not self.valid():return
  path=urlsplit(self.path).path
  if path in ['/','/index.html']:return self.send(page(),'text/html; charset=utf-8')
  if path=='/api/list':return self.send(catalogue())
  if path.startswith('/api/status/'):
   if self.headers.get('X-Studio')!=TOKEN:return self.send_error(403)
   return self.send(jobs.get(path.split('/')[-1],dict(done=True,error='処理がありません')))
  if not re.fullmatch(r'/(VEBL_[a-zA-Z0-9_]+\.mp4|materials/M[\w-]+\.(mp4|mov|webm|mkv|json))',path):return self.send_error(404)
  file=ROOT/path[1:]
  if not file.is_file() or not file.resolve().is_relative_to(ROOT):return self.send_error(404)
  total=file.stat().st_size;start,end=0,total-1
  r=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''))
  if r:
   start=int(r[1]);end=min(end,int(r[2] or end))
   if start>end:return self.send_error(416)
  self.send_response(206 if r else 200);self.send_header('Content-Type',mimetypes.guess_type(file.name)[0] or 'application/octet-stream');self.send_header('Accept-Ranges','bytes')
  if r:self.send_header('Content-Range',f'bytes {start}-{end}/{total}')
  self.send_header('Content-Length',str(end-start+1));self.end_headers()
  with file.open('rb') as f:
   f.seek(start);left=end-start+1
   try:
    while left:
     block=f.read(min(left,1024**2))
     if not block:break
     self.wfile.write(block);left-=len(block)
   except (BrokenPipeError,ConnectionResetError):pass
 def do_POST(self):
  if not self.valid():return
  if self.headers.get('X-Studio')!=TOKEN or self.headers.get('Origin','') not in ('','http://'+self.headers['Host']):return self.send_error(403)
  if self.path.startswith('/api/cancel/'):
   job=jobs.get(self.path.split('/')[-1])
   if job:job['cancel']=True
   return self.send({})
  if not lock.acquire(False):return self.send({'error':'別の処理を実行中です'},status=409)
  tmp=None
  try:
   options=json.loads(self.headers['X-Settings'])
   if self.path=='/api/build':
    profile=make(**options)
    def run(progress):return build(profile,progress=progress)
   elif self.path=='/api/compare':
    profile=manifest(options['name'])
    length=int(self.headers['Content-Length'])
    if length<1 or length>shutil.disk_usage(cache).free-64*1024**2:raise ValueError('空き容量を確認してください')
    with tempfile.NamedTemporaryFile(dir=cache,delete=False) as f:
     tmp=Path(f.name)
     while length:
      chunk=self.rfile.read(min(length,2**20))
      if not chunk:raise ValueError('転送が中断されました')
      f.write(chunk);length-=len(chunk)
    def run(progress):
     try:
      if options.get('raw'):return inspect_raw(profile,tmp,progress)
      return compare(profile,tmp,progress,int(options['start']),options['stop'],cache=cache/(profile['name']+'.json'))
     finally:tmp.unlink(missing_ok=True)
   else:raise ValueError('unknown operation')
   jobs.clear();uid=secrets.token_hex(10);jobs[uid]=dict(done=False,progress=0,label='準備中')
   threading.Thread(target=task,args=(jobs[uid],run),daemon=True).start()
  except Exception as e:
   lock.release()
   if tmp:tmp.unlink(missing_ok=True)
   return self.send({'error':str(e)},status=400)
  self.send({'job':uid})
if __name__=='__main__':
 if any(not shutil.which(x) for x in ['ffmpeg','ffprobe']):sys.exit('FFmpeg / ffprobe を PATH に追加してください。')
 server=http.server.ThreadingHTTPServer(('127.0.0.1',int(os.getenv('VIDEOBENCH_PORT','8765'))),Handler)
 url='http://127.0.0.1:%d/'%server.server_port;print(url,flush=True)
 if '--no-browser' not in sys.argv:webbrowser.open(url)
 try:server.serve_forever()
 except KeyboardInterrupt:server.server_close()
