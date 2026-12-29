const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),cp=require('node:child_process');
const html=fs.readFileSync('index.html','utf8');
const sources=[...html.matchAll(/<script ([^>]*)>([\s\S]*?)<\/script>/g)];
function boot(id){
 const ctx={location:{search:'?master='+id},URLSearchParams,crypto:crypto.webcrypto,TextEncoder};
 ctx.window=ctx;
 for(const name of ['masterProfiles','00b_pixel_measurement_core','00d_score_report_core','01g_sample_plan_core']){
   const script=sources.find(s=>s[1].includes(name));
   vm.runInNewContext(script[2],ctx);
 }
 return ctx;
}
for(const [id,fps] of [['hd',30],['4k',60],['8k',120]]){
 const ctx=boot(id),p=ctx.VEBL_PROFILE,core=ctx.VEBL.samplePlanCore,px=ctx.VEBL.pixelMeasurementCore;
 test(id+' real master, timeline, profile separation, scene boundaries and 128 adjacent pairs',async()=>{
  const data=fs.readFileSync(p.file);
  assert.equal(data.length,p.size);
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),p.sha256);
  const file=new Blob([data]);
  assert.equal((await ctx.veblAudit.timeline(file)).status,'pass');
  for(const other of ctx.VEBL_PROFILES.filter(x=>x.id!==id))assert.equal((await ctx.veblAudit.timeline(file,other)).status,'mismatch');
  assert.equal(core.fps,fps);
  const plan=core.buildStandardSamplePlan(256,0,0,110);
  assert.equal(plan.length,256);
  for(let i=0;i<256;i+=2){
    const scene=core.scenes[Math.floor(i/16)];
    assert.ok(plan[i].t>=scene.start&&plan[i+1].t<scene.end);
    assert.ok(Math.abs((plan[i+1].t-plan[i].t)*fps-1)<1e-6);
  }
  if(id==='hd')assert.equal(crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex'),'60993e2b6f21156b88ca5b364aff324f3c7d88e942e4d32e46132c58da714b21');
  const m=px.measure({data:new Uint8Array(64*64*4)},{data:new Uint8Array(64*64*4)},64,64);
  const many=px.aggregateMeasurements(Array(256).fill({...m,hist:[p.width*p.height*3,...Array(255).fill(0)]}));
  assert.equal(many.score,100);
  assert.equal(many.hist[0],p.width*p.height*3*256);
  assert.equal((await ctx.veblAudit.timeline(new Blob([new Uint8Array(12)]))).status,'unverified');
 });
 if(process.env.VIDEO_TEST)test(id+' intentional degradation in actual lossless video clips',()=>{
  function ff(args,input){return cp.execFileSync('ffmpeg',['-loglevel','error','-threads','2',...args],{input,maxBuffer:32*1024*1024})}
  const raw=ff(['-ss','6','-i',p.file,'-frames:v','4','-vf','crop=640:360:iw*0.26-320:ih*0.50-180','-pix_fmt','rgba','-f','rawvideo','-']);
  const scores=[];
  for(const filter of ['null','gblur=sigma=3','lutrgb=r=val*0.7','scale=160:90,scale=640:360']){
   const clip=ff(['-f','rawvideo','-s','640x360','-r',String(fps),'-pix_fmt','rgba','-i','-','-filter_threads','1','-vf',filter,'-pix_fmt','bgra','-c:v','ffv1','-f','matroska','-'],raw);
   const decoded=ff(['-i','-','-pix_fmt','rgba','-f','rawvideo','-'],clip);
   assert.equal(decoded.length,raw.length);
   const rows=[],size=640*360*4;
   for(let i=0;i<raw.length;i+=size)rows.push(px.measure({data:raw.subarray(i,i+size)},{data:decoded.subarray(i,i+size)},640,360));
   scores.push(px.aggregateMeasurements(rows).score);
  }
  console.log(id,scores);
  assert.equal(scores[0],100);
  for(const score of scores.slice(1))assert.ok(score<100);
 });
}
for(const id of ['4k','8k']){
 test(id+' native strip, duplicate and all scene aggregation',()=>{
  const ctx=boot(id),profile=ctx.VEBL_PROFILE,px=ctx.VEBL.pixelMeasurementCore;
  const w=profile.width,k=w/1920;
  const a={data:new Uint8ClampedArray(w*profile.height*4)},b={data:new Uint8ClampedArray(a.data.length)};
  for(let y=906*k;y<918*k;y+=3){
   for(let x=60*k;x<400*k;x++){
    const i=4*(y*w+x);
    a.data.fill(x%2?240:16,i,i+3);
    b.data.fill(128,i,i+3);
   }
  }
  assert.equal(ctx.veblAudit.detail(a,a,w,1)[0].contrastRatio,1);
  assert.equal(ctx.veblAudit.detail(a,b,w,1)[0].contrastRatio,0);
  assert.equal(ctx.veblAudit.detail(a,b,w,0),null);
  const black={data:new Uint8ClampedArray(64*64*4)},white={data:new Uint8ClampedArray(64*64*4).fill(244)};
  const core=ctx.VEBL.samplePlanCore,score=ctx.VEBL.scoreReportCore;
  const meta={width:w,height:profile.height,aspect:16/9,duration:110};
  function run(freeze){
   const rows=core.buildStandardSamplePlan(256,0,0,110).map(x=>{
    const motion=x.sceneIndex>=9&&x.pairRole==='second';
    const ref=motion?white:black,out=freeze?black:ref;
    return {...x,...px.measure(ref,out,64,64),temporal:motion?px.temporalMeasure(black,black,ref,out):null};
   });
   return score.build(rows,true,{source:meta,output:meta},true,core.scenes,px);
  }
  const good=run(false),bad=run(true);
  assert.equal(good.temporal.pairs,56);assert.equal(good.overallScore,100);
  assert.equal(bad.temporal.freezeCandidates,56);assert.ok(bad.overallScore<good.overallScore);
 });
}
