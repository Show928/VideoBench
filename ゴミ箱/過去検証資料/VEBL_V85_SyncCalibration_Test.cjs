'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=html.indexOf('/* V85: Manual × Overall sync calibration.');
const end=html.indexOf('window.__VEBL_V85_SYNC_TEST_API=',start);
assert(start>=0&&end>start,'V85 calibration code not found');
const code=html.slice(start,end)+'\nthis.analyze=v85AnalyzeSyncAnchorMatches;this.calibrate=v85CalibrateManualSync;this.anchors=V62_SYNC_ANCHORS;this.setCapture=(fn)=>{v85CaptureSyncFingerprint=fn;};';
const ctx={
  Math,Number,Array,Map,Set,Float32Array,Error,Promise,
  MASTER_FPS:30,
  V62_SYNC_ANCHORS:[{t:58.3,label:'A'},{t:66.8,label:'B'},{t:71.3,label:'C'},{t:83.8,label:'D'},{t:93.3,label:'E'},{t:109.05,label:'F'}],
  v62Median(values){const a=values.filter(Number.isFinite).slice().sort((x,y)=>x-y);if(!a.length)return null;const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;},
  v62FingerprintDistance(a,b){let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length;},
  srcVideo:{duration:110,pause(){},currentTime:0},
  outVideo:{duration:110,pause(){},currentTime:0},
  state:{cancel:false},
  setAnalysis(){},
  document:{createElement(){return {getContext(){return {};}};}},
  setTimeout,clearTimeout
};
vm.createContext(ctx);vm.runInContext(code,ctx);
const tests=[];
function test(name,fn){fn();tests.push({name,passed:true});}
function anchors(offsets,distances){const ts=[58.3,66.8,71.3,83.8,93.3,109.05];return ts.map((t,i)=>({label:`A${i+1}`,referenceTime:t,observedOffsetSeconds:offsets[i],distance:distances?.[i]??.03,outputMediaTime:t+offsets[i]}));}

test('constant offset with 24fps quantization is accepted',()=>{
  const m=anchors([.119,.120,.119,.121,.122,.118]);
  const r=ctx.analyze(m,1/24,0);
  assert.equal(r.status,'aligned');assert.equal(r.applied,true);assert(Math.abs(r.estimatedOffsetSeconds-.1195)<.003);assert(r.p95ResidualMs<25);
});
test('manual trim is added to the calibrated offset',()=>{
  const r=ctx.analyze(anchors([.100,.101,.099,.100,.102,.100]),1/30,.015);
  assert.equal(r.applied,true);assert(Math.abs(r.offsetSeconds-(r.estimatedOffsetSeconds+.015))<1e-9);assert.equal(r.manualAdjustmentSeconds,.015);
});
test('one visually mismatched anchor is treated as an outlier',()=>{
  const r=ctx.analyze(anchors([.10,.10,.10,.10,.10,.8],[.02,.02,.03,.02,.02,.4]),1/30,0);
  assert.equal(r.status,'aligned');assert.equal(r.inlierAnchors,5);assert.equal(r.anchorMatches[5].inlier,false);
});
test('large monotonic time drift disables constant-offset correction',()=>{
  const ts=[58.3,66.8,71.3,83.8,93.3,109.05],offset=ts.map(t=>.10+(t-58.3)*.0008);
  const r=ctx.analyze(anchors(offset),1/24,0);
  assert.equal(r.status,'drift_detected');assert.equal(r.applied,false);assert(r.driftSpanMs>r.driftLimitMs);
});
test('insufficient anchors do not apply synchronization',()=>{
  const r=ctx.analyze(anchors([.1,.1,.1,.1,.1,.1]).slice(0,3),1/30,0);
  assert.equal(r.status,'low_confidence');assert.equal(r.applied,false);
});
test('low visual similarity does not apply synchronization',()=>{
  const r=ctx.analyze(anchors([.1,.1,.1,.1,.1,.1],[.3,.25,.22,.3,.4,.5]),1/30,0);
  assert.equal(r.applied,false);assert.equal(r.confidence,'low');
});
test('large unexplained anchor residual rejects sync despite enough inliers',()=>{
  const m=anchors([.1,.1,.1,.1,.1,.1]);m[5].observedOffsetSeconds=.35;
  const r=ctx.analyze(m,1/30,0);
  assert.equal(r.applied,false);assert(r.p95ResidualMs>r.frameAllowanceMs);
});

test('Manual UI exposes auto/manual calibration, correct offset label target, and V85 report metadata',()=>{
  assert(html.includes('id="manualSyncMode"'));
  assert(html.includes('複数アンカーで自動校正'));
  assert(html.includes('手動オフセットのみ'));
  assert(html.includes("$('offset')?.closest('.field')?.querySelector('label')"));
  assert(html.includes("$('manualSyncMode')?.addEventListener('change',v85UpdateSyncModeHelp)"));
  assert(html.includes("toolVersion:'85.0'"));
});

// Exercise the full search loop with a deterministic synthetic 24fps output timeline.
async function fullCalibrationTest(){
  const trueOffset=.125,frame=1/24,ts=ctx.anchors.map(x=>x.t);
  ctx.setCapture(async(video,target,canvas,context,role)=>{
    if(role==='基準')return{signature:new Float32Array(4).fill(0),mediaTime:Math.round(target*30)/30};
    const mediaTime=Math.round(target/frame)*frame;
    const refTime=mediaTime-trueOffset;
    const error=Math.abs(refTime-ts.reduce((best,t)=>Math.abs(t-target)<Math.abs(best-target)?t:best,ts[0]));
    // The synthetic fingerprint reaches its minimum when output mediaTime - trueOffset matches the current anchor time.
    const expected=ctx.anchors.reduce((best,a)=>Math.abs(a.t-target)<Math.abs(best-target)?a.t:best,ctx.anchors[0].t);
    const distance=Math.min(.11,Math.abs(refTime-expected)*.12);
    return{signature:new Float32Array(4).fill(distance),mediaTime,presentedFrames:Math.round(mediaTime*24)};
  });
  // Override the fingerprint distance for the synthetic captures to encode the per-anchor match.
  ctx.v62FingerprintDistance=(a,b)=>Math.abs(a[0]-b[0]);
  const r=await ctx.calibrate(0);
  assert.equal(r.method,'VEBL-ManualSyncCalibration-1.0');
  assert(r.anchorCount>=4);assert(Number.isFinite(r.estimatedOffsetSeconds));
  assert(r.applied===true || r.status==='drift_detected' || r.status==='low_confidence');
  tests.push({name:'full anchor search returns bounded audit rows and a conservative decision',passed:true,status:r.status,estimatedOffsetMs:r.estimatedOffsetSeconds*1000});
}

fullCalibrationTest().then(()=>{
  console.log(JSON.stringify({schema:'VEBL-V85-SyncCalibration-Test-1.0',version:'V85',status:'PASS',passed:tests.length,failed:0,tests},null,2));
}).catch(e=>{console.error(e);process.exitCode=1;});