/* Standalone reference-master input controller.
 * Owns the verified reference media lifecycle; no legacy measurement loader is used.
 */
(()=>{
 'use strict';
 const root=window.VEBL||(window.VEBL=Object.create(null));
 const media=root.media,adapterApi=root.htmlVideoMediaAdapter;
 if(!media?.video||!media?.setFile||!adapterApi?.create)throw new Error('Standalone reference media dependencies are not ready.');
 const video=media.video('reference');
 const adapter=adapterApi.create({document,URL});
 const nav=window.navigator||{};
 const log=window.__VEBL_V82_LOAD_DIAGNOSTICS||{schema:'VEBL-V82-VideoLoadDiagnostics-1.0',events:[],lastByRole:{}};
 const exportLog=window.__VEBL_EXPORT_VIDEO_DIAGNOSTICS||{schema:'VEBL-EXPORT-VIDEO-LOAD-DIAGNOSTICS-1.0',events:[],lastEvent:null};
 const loadGate={source:'idle',export:'idle'};
 function record(entry={}){
  const row={at:new Date().toISOString(),...entry};
  log.events.push(row);if(log.events.length>200)log.events.shift();
  if(row.role)log.lastByRole[row.role]=row;
  if(row.role==='export'){exportLog.events.push(row);if(exportLog.events.length>500)exportLog.events.shift();exportLog.lastEvent=row;}
  return row;
 }
 function notify(which,detail={}){
  if(!['source','export'].includes(which))return null;
  const phase=detail.phase||'loading';loadGate[which]=phase;
  const payload={which,...detail,phase,at:Date.now()};
  window.dispatchEvent(new CustomEvent('vebl:video-load-progress',{detail:payload}));
  return payload;
 }
 const diagnostics=Object.freeze({
  contract:'vebl.media-input-diagnostics',version:'1.0.0',record,notify,
  snapshot:()=>({loadGate:{...loadGate},events:log.events.slice(-200),lastByRole:{...log.lastByRole}}),
  get exportEvents(){return exportLog.events.slice(-500);},
  get loadGate(){return{...loadGate};}
 });
 root.mediaInputDiagnostics=diagnostics;
 window.__VEBL_V82_LOAD_DIAGNOSTICS=log;
 window.__VEBL_EXPORT_VIDEO_DIAGNOSTICS=exportLog;
 window.__veblVideoLoadGate=loadGate;
 window.__veblNotifyVideoLoad=notify;
 window.__veblRecordVideoLoadEvent=record;
 let generation=0,active=null,pendingTask=Promise.resolve();
 const retryable=new Set(['NETWORK','RESOURCE_NOT_SELECTED','TIMEOUT_METADATA','TIMEOUT_FIRST_FRAME','TIMEOUT_TOTAL']);
 const appleWebKit=()=>{
  const ua=String(nav.userAgent||''),platform=String(nav.platform||'');
  return /iPad|iPhone|iPod|CriOS|FxiOS/i.test(ua)||/iPad|iPhone|iPod/i.test(platform)||(platform==='MacIntel'&&Number(nav.maxTouchPoints)>1);
 };
 const sameOriginUrl=value=>{
  if(typeof value!=='string'||!value.trim())return null;
  try{
   const base=new URL(document.baseURI||window.location.href),candidate=new URL(value,base);
   return /^https?:$/.test(candidate.protocol)&&candidate.origin===base.origin?candidate.href:null;
  }catch(_){return null;}
 };
 function ensureMobilePreview(file,options){
  if(!appleWebKit())return null;
  const previewId='veblReferenceMediaPreview',pickerInputId='veblMasterFileInput';
  let preview=document.getElementById(previewId);
  const pickerAnchor=document.getElementById(pickerInputId)?.closest('.vebl-file-picker');
  if(!preview){
   preview=document.createElement('div');preview.id=previewId;
   preview.innerHTML='<p class="vebl-export-preview-title">基準動画プレビュー</p><small class="vebl-export-preview-hint">通常は自動で読み込みます。読み込みが進まない場合は下のボタンをタップしてください。検証済み動画をミュートで読み込み、先頭フレームの確認後に停止します。</small>';
   const badge=document.getElementById('veblSourceLoadBadge');
   (badge||pickerAnchor)?.insertAdjacentElement('afterend',preview);
  }
  let button=preview?.querySelector('[data-vebl-user-load]');
  if(preview&&!button){
   button=document.createElement('button');button.type='button';button.dataset.veblUserLoad='true';
   button.textContent='タップして動画の読み込みを開始';
   button.style.cssText='display:block;width:100%;margin:8px 0;padding:10px 14px;border:1px solid #9bb2d2;border-radius:9px;background:#edf4ff;color:#294b78;font-size:13px;font-weight:700;';
   preview.appendChild(button);
  }
  if(button&&!options.userGestureLoad){button.disabled=false;button.style.display='block';button.textContent='タップして動画の読み込みを開始';}
  if(preview){
   preview.__veblStartUserLoad=()=>loadReference(file,{...options,userGestureLoad:true});
   if(button&&button.dataset.listenerAttached!=='true'){
    button.dataset.listenerAttached='true';
    button.addEventListener('click',()=>{
     const start=preview.__veblStartUserLoad;
     if(typeof start!=='function'||button.disabled)return;
     button.disabled=true;button.textContent='読み込みを開始しています…';
     let task;try{task=start();}catch(_){button.disabled=false;button.textContent='もう一度タップして読み込み';return;}
     Promise.resolve(task).then(result=>{
      if(result?.source?.width&&video.readyState>=2){button.textContent='読み込み済み';button.style.display='none';}
      else{button.disabled=false;button.textContent='もう一度タップして読み込み';}
     }).catch(()=>{button.disabled=false;button.textContent='もう一度タップして読み込み';});
    });
   }
   preview.dataset.active='true';preview.appendChild(video);
  }
  video.classList.remove('hidden');video.removeAttribute('aria-hidden');video.removeAttribute('tabindex');
  video.controls=false;video.autoplay=false;video.muted=true;video.playsInline=true;video.preload='auto';
  video.removeAttribute('autoplay');video.setAttribute('muted','');video.setAttribute('playsinline','');
  video.style.setProperty('display','block','important');video.style.setProperty('position','relative','important');
  video.style.setProperty('width','100%','important');video.style.setProperty('height','auto','important');
  video.style.setProperty('max-height','360px','important');video.style.setProperty('opacity','1','important');
  video.style.setProperty('visibility','visible','important');video.style.setProperty('pointer-events','auto','important');
  video.style.setProperty('aspect-ratio','16 / 9','important');video.style.setProperty('object-fit','contain','important');
  const rect=preview?.getBoundingClientRect?.(),anchorRect=pickerAnchor?.getBoundingClientRect?.();
  record({role:'reference',event:'media-surface-promoted-to-visible-player',playbackPolicy:'manual-only',automaticPlaybackRequested:false,previewId,previewConnected:!!preview?.isConnected,anchorId:pickerAnchor?.id||null,anchorRect:anchorRect?{x:anchorRect.x,y:anchorRect.y,width:anchorRect.width,height:anchorRect.height}:null,previewRect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,controls:video.controls,autoplay:video.autoplay,muted:video.muted,playsInline:video.playsInline,preload:video.preload});
  return button||null;
 }
 function sourceModes(options,verifiedUrl){
  if(options.userGestureLoad)return[verifiedUrl?'verified-http-url':'object-url'];
  if(!appleWebKit())return['object-url'];
  return['object-url','srcObject-blob',...(verifiedUrl?['verified-http-url']:[])];
 }
 async function loadReference(file,options={}){
  if(!file||typeof file.arrayBuffer!=='function'||!(Number(file.size)>0))throw new TypeError('基準動画に有効なファイルを指定してください。');
  const operation=++generation,previous=active;
  if(previous)previous.controller.abort('A newer reference file was selected.');
  try{await(previous?.task||pendingTask);}catch(_){}
  if(operation!==generation)return null;
  if(previous?.handle)try{await adapter.close(previous.handle);}catch(_){}
  if(operation!==generation)return null;
  try{media.clear('reference');}catch(error){throw new Error('前の基準動画を解除できませんでした：'+(error?.message||String(error)));}
  const controller=new AbortController();
  const state={operation,controller,file,handle:null,task:null,loading:true};
  active=state;
  window.__veblInvalidateMeasurementResult?.('新しい基準動画を読み込んでいます。再分析してください。');
  media.setFile('reference',file);
  const verifiedUrl=appleWebKit()?sameOriginUrl(options.verifiedSourceUrl):null;
  const modes=sourceModes(options,verifiedUrl);
  const mobileButton=ensureMobilePreview(file,options);
  const fileInfo={fileName:String(file.name||''),fileSize:Number(file.size)||0,fileType:String(file.type||''),lastModified:Number.isFinite(file.lastModified)?file.lastModified:null};
  notify('source',{phase:'loading',step:'metadata',progress:2,message:'基準動画を読み込んでいます。',fileName:file.name||'基準動画'});
  record({role:'reference',event:'load-start',...fileInfo,attempts:modes.length,userGestureLoad:options.userGestureLoad===true});
  state.task=(async()=>{
   let lastError=null;
   try{
    for(let index=0;index<modes.length;index++){
     if(operation!==generation||controller.signal.aborted)throw Object.assign(new Error('基準動画の読み込みが中断されました。'),{name:'AbortError'});
     const sourceMode=modes[index],attempt=index+1;
     record({role:'reference',event:'load-attempt-start',attempt,sourceMode,...fileInfo,verifiedSourceFallbackAvailable:!!verifiedUrl});
     notify('source',{phase:'loading',step:sourceMode==='verified-http-url'?'verified-fallback':'metadata',progress:Math.min(85,12+index*12),message:attempt===1?'基準動画を読み込んでいます。':'別の読み込み方式を試しています。',fileName:file.name||'基準動画'});
     try{
      const handle=await adapter.openInPlace(video,file,{
       role:'reference',signal:controller.signal,sourceMode,verifiedSourceUrl:sourceMode==='verified-http-url'?verifiedUrl:null,
       selectionTimeoutMs:appleWebKit()?25000:8000,firstFrameTimeoutMs:20000,loadDelayMs:sourceMode==='srcObject-blob'?300:0,
       onProgress:percent=>{
        if(active!==state||controller.signal.aborted)return;
        const value=Number(percent)||0;
        notify('source',{phase:'loading',step:value>=45?'decode':'metadata',progress:Math.min(96,12+value*.82),message:value>=45?'基準動画の先頭フレームをデコードしています。':'基準動画のメタデータを読み込んでいます。',fileName:file.name||'基準動画'});
       }
      });
      if(active!==state||operation!==generation||controller.signal.aborted){await adapter.close(handle);return null;}
      state.handle=handle;state.loading=false;
      media.setUrl('reference',handle.url);
      media.publishMetadata('reference',file,video);
      window.__veblSetLegacyMediaLoadedFile?.('source',file);
      const result={role:'reference',fileName:String(file.name||''),fileSize:Number(file.size)||0,width:handle.metadata.width,height:handle.metadata.height,duration:handle.metadata.duration,decoder:handle.metadata.decoder,sourceMode:handle.sourceMode};
      record({role:'reference',event:'load-ready',attempt,sourceMode,...result,readyState:video.readyState,networkState:video.networkState,firstFrameVerified:true});
      notify('source',{phase:'ready',step:'complete',progress:100,fileName:result.fileName,message:'読み込み完了'});
      if(mobileButton){mobileButton.textContent='読み込み済み';mobileButton.style.display='none';mobileButton.disabled=true;}
      return root.engine?.inputs?.snapshot?.()||{source:media.snapshot()?.reference||null,export:media.snapshot()?.export||null};
     }catch(error){
      lastError=error;
      record({role:'reference',event:'load-failed',attempt,sourceMode,code:error?.code||'UNKNOWN',stage:error?.stage||'unknown',errorName:error?.name||'Error',message:error?.message||String(error),diagnostics:{readyState:video.readyState,networkState:video.networkState,mediaErrorCode:video.error?.code??null,width:video.videoWidth||null,height:video.videoHeight||null,duration:Number.isFinite(video.duration)?video.duration:null,hasSrc:!!video.getAttribute?.('src'),hasCurrentSrc:!!video.currentSrc,hasSrcObject:!!video.srcObject}});
      if(error?.name==='AbortError'||controller.signal.aborted||active!==state||operation!==generation)throw error;
      const hasNext=index<modes.length-1;
      if(!hasNext||!retryable.has(error?.code))throw error;
     }
    }
    throw lastError||new Error('基準動画を読み込めませんでした。');
   }catch(error){
    state.loading=false;
    const stale=active!==state||operation!==generation||controller.signal.aborted;
    if(!stale){
     active=null;
     try{media.clear('reference');}catch(_){}
     window.__veblSetLegacyMediaLoadedFile?.('source',null);
     const cancelled=error?.name==='AbortError';
     notify('source',{phase:cancelled?'idle':'error',step:cancelled?'cancelled':'error',progress:100,fileName:file.name||'基準動画',error:error?.message||String(error),message:cancelled?'読み込みを中止しました。':'基準動画を読み込めませんでした。'});
     record({role:'reference',event:cancelled?'load-cancelled-final':'load-error-final',...fileInfo,errorName:error?.name||'Error',code:error?.code||'UNKNOWN',stage:error?.stage||'unknown',message:error?.message||String(error)});
     if(mobileButton&&!cancelled){mobileButton.disabled=false;mobileButton.textContent='もう一度タップして読み込み';}
    }
    if(stale||cancelled)return null;
    throw error;
   }
  })();
  pendingTask=state.task.catch(()=>{});
  return state.task;
 }
 function reset(){
  generation++;
  const previous=active;active=null;
  if(previous){previous.loading=false;previous.controller.abort('Measurement inputs were reset.');if(previous.handle)void adapter.close(previous.handle).catch(()=>{});pendingTask=previous.task?.catch(()=>{})||Promise.resolve();}
  try{media.clear('reference');}catch(_){}
  window.__veblSetLegacyMediaLoadedFile?.('source',null);
  notify('source',{phase:'idle',step:'idle',progress:0,message:'未選択'});
  return true;
 }
 window.addEventListener('vebl:inputs-reset',reset);
 const api=Object.freeze({
  contract:'vebl.standalone-reference-media-input',version:'1.0.0',loadReference,reset,
  isLoading:()=>active?.loading===true,
  getCurrentFile:()=>active?.file||media.file('reference')||null,
  getHandleCount:()=>adapter.getOpenHandleCount(),
  selfTest:()=>({status:typeof loadReference==='function'&&typeof reset==='function'?'PASS':'FAIL',sourceModes:['object-url','srcObject-blob','verified-http-url'],usesStandaloneAdapter:true})
 });
 Object.defineProperty(root,'standaloneReferenceMediaInput',{configurable:false,enumerable:true,writable:false,value:api});
 window.dispatchEvent?.(new CustomEvent('vebl:standalone-reference-media-input-ready',{detail:{version:api.version}}));
})();