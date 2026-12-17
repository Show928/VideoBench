'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

async function startServer(){
 const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://127.0.0.1');
  if(url.pathname==='/'||url.pathname==='/index.html'){
   response.writeHead(200,{'content-type':'text/html; charset=utf-8'});
   response.end(html);
   return;
  }
  const relative=decodeURIComponent(url.pathname).replace(/^\/+/,'');
  const filePath=path.resolve(root,relative);
  if(filePath!==root&&!filePath.startsWith(root+path.sep)){
   response.writeHead(403).end();return;
  }
  fs.readFile(filePath,(error,buffer)=>{
   if(error){response.writeHead(404).end();return;}
   const extension=path.extname(filePath).toLowerCase();
   const mime=extension==='.js'?'text/javascript; charset=utf-8':extension==='.css'?'text/css; charset=utf-8':extension==='.json'?'application/json':extension==='.svg'?'image/svg+xml':'application/octet-stream';
   response.writeHead(200,{'content-type':mime});response.end(buffer);
  });
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return{server,url:'http://127.0.0.1:'+server.address().port};
}

test('environment editor is collapsed, separated and keyboard-operable across browser engines', {timeout:180000}, async()=>{
 const {server,url}=await startServer();
 const engines=[{name:'Chromium',launcher:chromium,options:{args:['--no-sandbox']}},{name:'Firefox',launcher:firefox,options:{}},{name:'WebKit',launcher:webkit,options:{}}];
 const failures=[];
 try{
  for(const engine of engines){
   let browser;
   try{
    browser=await engine.launcher.launch({headless:true,...engine.options});
    for(const viewport of [{width:1440,height:900,label:'desktop'},{width:390,height:844,label:'mobile'}]){
     const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height}});
     const pageErrors=[];
     page.on('pageerror',error=>pageErrors.push(error.message));
     await page.route('**/*.mp4',route=>route.fulfill({status:404,contentType:'video/mp4',body:''}));
     await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
     await page.waitForFunction(()=>!document.body.classList.contains('vebl-booting'),null,{timeout:60000});
     assert.equal(await page.evaluate(()=>document.body.classList.contains('vebl-boot-failed')),false,engine.name+' application boot succeeds');
     const appVersion=await page.locator('meta[name="vebl-build-version"]').getAttribute('content');
     assert.ok(appVersion,engine.name+' build metadata is present');
     const versionBadge=page.locator('#veblVersionBadge');
     const footerVersion=page.locator('#veblFooterVersion');
     await versionBadge.waitFor({state:'visible',timeout:10000});
     assert.equal((await versionBadge.textContent()).trim(),'v'+appVersion,engine.name+' header version matches build metadata');
     assert.equal((await footerVersion.textContent()).trim(),appVersion,engine.name+' footer version matches build metadata');
     assert.equal(await versionBadge.evaluate(element=>getComputedStyle(element).fontSize),'10px',engine.name+' version label remains visually quiet');
     const panel=page.locator('#v8RelativeBenchmark');
     await panel.waitFor({state:'attached',timeout:20000});
     await panel.evaluate(element=>{
      let parent=element;
      while(parent){
       parent.classList?.remove('hidden');
       parent.removeAttribute?.('hidden');
       parent.style?.setProperty('display','block','important');
       parent.style?.setProperty('visibility','visible','important');
       parent.style?.setProperty('opacity','1','important');
       parent=parent.parentElement;
      }
     });
     const details=page.locator('#v8EnvironmentDetails');
     await details.waitFor({state:'attached',timeout:10000});
     await details.evaluate(element=>{
      let node=element;
      while(node){
       node.hidden=false;
       node.removeAttribute('hidden');
       node.classList?.remove('hidden');
       node.style?.setProperty('display','block','important');
       node.style?.setProperty('visibility','visible','important');
       node.style?.setProperty('opacity','1','important');
       node.style?.setProperty('height','auto','important');
       node.style?.setProperty('max-height','none','important');
       node.style?.setProperty('overflow','visible','important');
       node.style?.setProperty('content-visibility','visible','important');
       node.style?.setProperty('clip-path','none','important');
       node.style?.setProperty('transform','none','important');
       node=node.parentElement;
      }
     });
     assert.equal(await details.isVisible(),true,engine.name+' '+viewport.label+' editor is exposed for the E2E fixture');
     assert.equal(await details.evaluate(element=>element.open),false,engine.name+' '+viewport.label+' editor starts collapsed');
     const summary=details.locator('summary');
     await summary.focus();
     assert.equal(await summary.evaluate(element=>document.activeElement===element),true);
     await page.keyboard.press('Enter');
     assert.equal(await details.evaluate(element=>element.open),true,engine.name+' '+viewport.label+' summary opens editor');
     for(const id of ['v8EnvOsName','v8EnvBrowserVersion','v8ExportOsName','v8ExportOsVersion','v8ExportDeviceModel','v8EnvTargetVersion','v8EnvEncoderEngine']){
      const input=page.locator('#'+id);
      await input.waitFor({state:'visible'});
      await input.fill('E2E '+id);
      assert.equal(await input.inputValue(),'E2E '+id,engine.name+' '+id+' accepts edit');
     }
     const layout=await details.locator('.v8-environment-fields').evaluate(element=>{
      const style=getComputedStyle(element);
      return{columns:style.gridTemplateColumns,scrollWidth:element.scrollWidth,clientWidth:element.clientWidth};
     });
     assert.ok(layout.columns&&layout.columns!=='none',engine.name+' '+viewport.label+' editor uses grid layout');
     assert.ok(layout.scrollWidth<=layout.clientWidth+1,engine.name+' '+viewport.label+' editor has no horizontal overflow');
     assert.deepEqual(pageErrors,[],engine.name+' '+viewport.label+' page errors');
     await page.close();
    }
   }catch(error){
    failures.push({engine:engine.name,message:error.message});
   }finally{
    if(browser)await browser.close();
   }
  }
  assert.deepEqual(failures,[],'environment editor browser acceptance failures');
 }finally{
  await new Promise(resolve=>server.close(resolve));
 }
});
