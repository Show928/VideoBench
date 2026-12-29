import os, threading, http.server, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 p=b.new_page();p.on('pageerror',lambda e:print(e));p.goto(f'http://127.0.0.1:{server.server_port}/?master=4k')
 result=p.evaluate("""async()=>{
 const file=await (await fetch(VEBL_PROFILE.file)).blob();
 const adapter=VEBL.htmlVideoMediaAdapter.create();
 const handle=await adapter.open(file,{role:'reference'});
 const run=async()=>{const f=await adapter.capture(handle,6063.5/60,{width:3840,height:2160,fps:60,strictTimestamp:true,presentationTimeout:1400});return [veblAudit.clock(f,3840),f.audit.method,f.audit.status]};
 try{const first=await run(),second=await run();
 handle.video.requestVideoFrameCallback=()=>999999;
 return [first,second,await run()]}finally{await adapter.closeAll()}
}""")
 print(result)
 assert all(x[0]==6063 and x[2]=='verified' for x in result) and result[-1][1]=='WebCodecs-AVC-PTS'
 b.close()
server.shutdown()
