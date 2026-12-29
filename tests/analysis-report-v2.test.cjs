'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function sliceBetween(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, 'source markers must exist: ' + startMarker);
  return html.slice(start, end);
}

const extracted = [
  sliceBetween('const V8_MAJOR_TOOLS=[', 'function v8ReportItem'),
  sliceBetween('function v8BuildBenchmarkConditions(runReport){', 'function v8LoadBenchmarkStore()'),
  sliceBetween('function v8NormalizeToolName(name){', 'function v8RenderBenchmarkComparison(report)'),
  sliceBetween('function v8RenderBenchmarkComparison(report){', 'function v8RenderEnhancedReport(report){'),
  sliceBetween('function v8ClearTemporaryScoreReport(){', 'async function v8ImportBenchmarkFiles(fileList,')
].join('\n');

const elements = Object.create(null);
function makeElement() {
  const classes = new Set();
  return {
    textContent: '',
    _innerHTML: '',
    children: [],
    filledStyles: [],
    rectangles: [],
    get innerHTML() { return this._innerHTML; },
    set innerHTML(value) { this._innerHTML = String(value); this.textContent = this._innerHTML.replace(/<[^>]*>/g, ''); },
    hidden: false,
    title: '',
    className: '',
    append(...items) { this.children.push(...items); },
    appendChild(item) { this.children.push(item); return item; },
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
      toggle(name, force) {
        const next = force === undefined ? !classes.has(name) : Boolean(force);
        if (next) classes.add(name); else classes.delete(name);
        return next;
      }
    },
    setAttribute() {},
    clientWidth: 1100,
    parentElement: { clientWidth: 1100 },
    drawnText: [],
    getContext() {
      const target = this;
      return {
        clearRect() {},
        fillRect(x, y, width, height) {
          target.rectangles.push({ x, y, width, height, fillStyle: this.fillStyle });
          target.filledStyles.push(this.fillStyle);
        },
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
        roundRect() {}, rect() {},
        fill() { target.filledStyles.push(this.fillStyle); },
        fillText(value) { target.drawnText.push(String(value)); }
      };
    }
  };
}

[
  'v8RelativeBenchmark', 'v8RelativeSource', 'v8RelativeChartWrap',
  'v8RelativeEmptyState', 'v8RelativeBenchmarkChart', 'v8RelativeChartLegend', 'v8RelativeChartNote',
  'v8MajorToolList', 'v8BenchmarkBody', 'v8BenchmarkChart', 'v8BenchmarkChartNote', 'v8ScoreResults',
  'v8EnvironmentFilter', 'v8EnvironmentAdjustmentEnabled', 'v8EnvironmentAdjustmentStatus', 'v8EnvironmentApplyStatus', 'v8EnvironmentBuildNote', 'v8EnvironmentCurrentSummary', 'v8EnvOsName', 'v8EnvOsVersion', 'v8EnvOsBuild', 'v8EnvDeviceMaker', 'v8EnvDeviceModel', 'v8EnvCpu', 'v8EnvGpu', 'v8EnvBrowserName', 'v8EnvBrowserVersion', 'v8ExportOsName', 'v8ExportOsVersion', 'v8ExportOsBuild', 'v8ExportDeviceMaker', 'v8ExportDeviceModel', 'v8ExportCpu', 'v8ExportGpu', 'v8EnvTargetVersion', 'v8EnvTargetBuild', 'v8EnvEncoderMode', 'v8EnvEncoderEngine', 'v8EnvEncoderVersion'
].forEach(id => { elements[id] = makeElement(); });

const environmentStorage = new Map();
const sandbox = {
  localStorage: { getItem(key) { return environmentStorage.has(key) ? environmentStorage.get(key) : null; }, setItem(key,value) { environmentStorage.set(key,String(value)); } },
  v8State: { benchmarks: [], scoreReport: null },
  document: {
    body: { classList: { contains: () => false } },
    createElement: () => makeElement()
  },
  $: id => elements[id] || null
};
sandbox.window = sandbox;
sandbox.addEventListener = () => {};
vm.createContext(sandbox);
vm.runInContext(extracted, sandbox, { filename: 'index.html#benchmark-comparison' });
vm.runInContext('globalThis.__V8_REFERENCE_BENCHMARKS = V8_REFERENCE_BENCHMARKS;', sandbox);

const conditions = {
  workflowMode: 'easy',
  workflowScope: 'overall',
  analysisMode: 'standard',
  standardSuite: true,
  sceneIds: [1, 2],
  sceneSampleCounts: [
    { sceneId: 1, samples: 8 },
    { sceneId: 2, samples: 8 }
  ],
  sceneCount: 2,
  sampleCount: 16,
  samplingMethod: 'deterministic',
  samplingPlanVersion: 'test-plan-1',
  samplingPlanSha256: 'b'.repeat(64),
  analysisWidth: 1920,
  analysisHeight: 1080,
  scaleLimit: 0,
  offsetMs: 0,
  startSeconds: 0,
  endSeconds: 110
};

const output = {
  codec: 'h264',
  codecProfile: 'High',
  pixelFormat: 'yuv420p',
  width: 1920,
  height: 1080,
  fps: 30,
  bitrate: 20000000
};

function makeReport(overrides = {}) {
  return {
    schema: 'VEBL-Analysis-Report-2.0',
    reportVersion: '2.0',
    analysisId: 'analysis-test-001',
    createdAt: '2026-12-08T00:00:00.000Z',
    software: 'Test Editor',
    profile: 'H.264 / 20 Mbps',
    scoreModel: 'VEBL-WeightedGeo-CorrelationGroups-1.0',
    summary: { overallScore: 98.5 },
    categories: [
      { key: 'spatial', label: 'Spatial', score: 98.5, weight: 1 }
    ],
    comparisonContext: {
      reference: {
        name: 'master.mp4',
        size: 23200000,
        sha256: 'a'.repeat(64)
      },
      streams: { output: { ...output } },
      conditions: { ...conditions },
      environment: { platform: 'test-platform', userAgent: 'test-agent' }
    },
    ...overrides
  };
}


function environmentV2(){
 return{
  schema:'VEBL-Verification-Environment-2.0',capturedAt:'2026-12-17T00:00:00.000Z',
  videoBench:{name:'VideoBench',buildVersion:'91.0'},
  measurementEnvironment:{
   os:{name:'Windows',version:'11',build:'22631',architecture:'x64',source:'test'},
   device:{manufacturer:'Dell',model:'Measurement PC',cpu:'Intel i7',gpu:'RTX 4060',hardwareConcurrency:8,deviceMemoryGB:16},
   browser:{name:'Chrome',version:'134.0',engine:'Blink',userAgent:'test'},language:'ja'
  },
  exportEnvironment:{
   os:{name:'Windows',version:'11',build:'22631',architecture:'x64'},
   device:{manufacturer:'Dell',model:'Export PC',cpu:'Intel i7',gpu:'RTX 4060'},
   targetApplication:{name:'Test Editor',version:'25.1',build:'25.1.2'},
   encoder:{mode:'GPU',engine:'NVENC',version:'12'}
  },
  sources:{osVersion:'test',deviceModel:'manual',browserVersion:'test',manualFields:[]},migration:null
 };
}
function cloneEnvironment(){return JSON.parse(JSON.stringify(environmentV2()));}

test('application version uses one validated metadata source and a shared dynamic renderer',()=>{
 const meta=html.match(/<meta content="([^"]+)" name="vebl-build-version"\/>/);
 assert.ok(meta,'build version metadata exists');
 assert.equal(meta[1],'91.0','the build metadata remains the release source');
 assert.equal((html.match(/<span class="vebl-version-chip[^"]*" id="vebl(?:Title|Manual|Workspace)Version" data-vebl-version-display="compact"/g)||[]).length,3,'only the three active screens expose a version');
 assert.ok(html.includes("const DISPLAY_SELECTOR='[data-vebl-version-display=compact]'"));
 assert.ok(html.includes('const VERSION_PATTERN='));
 assert.ok(html.includes('new MutationObserver(refresh)'));
 assert.ok(html.includes('bodyObserver.observe(document.body'));
 assert.ok(html.includes("metaObserver.observe(meta,{attributes:true,attributeFilter:['content']})"));
 assert.ok(html.includes('VEBLVersionDisplay'));
 assert.ok(html.includes('.vebl-version-chip[hidden]{display:none!important}'));
 assert.doesNotMatch(html,/veblVersionBadge|veblFooterVersion|vebl-version-badge/);
 assert.ok(html.includes('position:absolute;top:-22px;right:2px'));
 assert.ok(html.includes('margin:0;pointer-events:none'));
 assert.doesNotMatch(html,/v77 · Browser Pipeline Audit|Video Export Benchmark Lab V87/);
});

test('v2 measurement and export metadata are retained in reports and collections',()=>{
 const environment=cloneEnvironment();
 const report=makeReport({comparisonContext:{...makeReport().comparisonContext,environment}});
 const record=sandbox.v8ParseBenchmarkFile(report,'environment-v2.json')[0];
 assert.equal(record.environment.schema,'VEBL-Verification-Environment-2.0');
 assert.equal(record.environment.measurementEnvironment.device.model,'Measurement PC');
 assert.equal(record.environment.exportEnvironment.device.model,'Export PC');
 assert.equal(record.environment.exportEnvironment.targetApplication.version,'25.1');
 const collection=sandbox.v8ParseBenchmarkFile({schema:'VEBL-Benchmark-Collection-1.0',records:[record]},'environment-collection.json')[0];
 assert.equal(collection.environment.measurementEnvironment.device.gpu,'RTX 4060');
 assert.equal(collection.environment.exportEnvironment.encoder.engine,'NVENC');
});

test('legacy v1 environment migrates only into measurement environment without inventing export host data',()=>{
 const legacy={
  schema:'VEBL-Verification-Environment-1.0',
  os:{name:'Windows',version:'11',build:'22631'},
  device:{manufacturer:'Dell',model:'XPS 15',cpu:'Intel i7',gpu:'RTX 4060'},
  browser:{name:'Chrome',version:'134.0',engine:'Blink'},
  targetApplication:{name:'Test Editor',version:'25.1',build:'25.1.2'},
  encoder:{mode:'GPU',engine:'NVENC',version:'12'}
 };
 const record=sandbox.v8ParseBenchmarkFile(makeReport({comparisonContext:{...makeReport().comparisonContext,environment:legacy}}),'legacy-env.json')[0];
 assert.equal(record.environment.measurementEnvironment.os.version,'11');
 assert.equal(record.environment.measurementEnvironment.device.model,'XPS 15');
 assert.equal(record.environment.exportEnvironment.os.name,'');
 assert.equal(record.environment.exportEnvironment.device.model,'');
 assert.equal(record.environment.exportEnvironment.targetApplication.version,'25.1');
 assert.equal(record.environment.exportEnvironment.encoder.engine,'NVENC');
 assert.ok(record.environment.migration.warnings.length>0);
 assert.notEqual(sandbox.v8CompareEnvironments(record.environment,record.environment).status,'same');
});

test('legacy reports without structured environment remain importable and explicitly incomplete',()=>{
 const record=sandbox.v8ParseBenchmarkFile(makeReport(),'legacy-env.json')[0];
 assert.equal(record.environment.migration.sourceSchema,'legacy-flat-environment');
 assert.equal(record.environment.exportEnvironment.device.model,'');
 assert.equal(sandbox.v8CompareEnvironments(record.environment,null).status,'unknown');
});

test('legacy v1 environment profile is migrated into separated v2 paths',()=>{
 environmentStorage.set('vebl_v8_environment_profile_v1',JSON.stringify({
  schema:'VEBL-Environment-Profile-1.0',
  host:{'os.name':'Windows','device.model':'Legacy Test PC','encoder.mode':'GPU'},
  applications:{'test editor':{'targetApplication.version':'25.1','targetApplication.build':'25.1.2'}}
 }));
 const profile=sandbox.v8LoadEnvironmentProfile();
 assert.equal(profile.schema,'VEBL-Environment-Profile-2.0');
 assert.equal(profile.host['measurementEnvironment.os.name'],'Windows');
 assert.equal(profile.host['measurementEnvironment.device.model'],'Legacy Test PC');
 assert.equal(profile.host['exportEnvironment.encoder.mode'],'GPU');
 assert.equal(profile.applications['test editor']['exportEnvironment.targetApplication.version'],'25.1');
});

test('manual environment profiles persist separately and stay scoped to each target application',()=>{
 const entered=cloneEnvironment();
 entered.sources.manualFields=[
  'exportEnvironment.device.model','exportEnvironment.device.gpu',
  'exportEnvironment.targetApplication.version','exportEnvironment.targetApplication.build'
 ];
 assert.equal(sandbox.v8SaveEnvironmentProfile(entered),true);
 const fresh=cloneEnvironment();
 fresh.measurementEnvironment.browser.version='135.0';
 fresh.exportEnvironment.device.model='';fresh.exportEnvironment.device.gpu='';
 fresh.exportEnvironment.targetApplication.version='';fresh.exportEnvironment.targetApplication.build='';
 const restored=sandbox.v8ApplyStoredEnvironmentProfile(sandbox.v8NormalizeEnvironment(fresh),'Test Editor');
 assert.equal(restored.exportEnvironment.device.model,'Export PC');
 assert.equal(restored.exportEnvironment.device.gpu,'RTX 4060');
 assert.equal(restored.measurementEnvironment.browser.version,'135.0');
 assert.equal(restored.exportEnvironment.targetApplication.version,'25.1');
 const other=cloneEnvironment();
 other.exportEnvironment.targetApplication.name='Other Editor';other.exportEnvironment.targetApplication.version='';
 const otherRestored=sandbox.v8ApplyStoredEnvironmentProfile(sandbox.v8NormalizeEnvironment(other),'Other Editor');
 assert.equal(otherRestored.exportEnvironment.targetApplication.version,'');
 assert.equal(otherRestored.exportEnvironment.device.model,'Export PC');
});

test('environment comparison requires complete data and reports measurement and export differences separately',()=>{
 const base=cloneEnvironment(),same=cloneEnvironment(),different=cloneEnvironment();
 different.measurementEnvironment.os.version='10';
 assert.equal(sandbox.v8CompareEnvironments(base,same).status,'same');
 assert.equal(sandbox.v8CompareEnvironments(base,different).status,'different');
 const incomplete=cloneEnvironment();incomplete.exportEnvironment.device.model='';
 assert.equal(sandbox.v8CompareEnvironments(base,incomplete).status,'partial');
 const noMeasurement=cloneEnvironment();noMeasurement.measurementEnvironment.browser.engine='';
 assert.notEqual(sandbox.v8CompareEnvironments(base,noMeasurement).status,'same');
 const buildDiff=cloneEnvironment();buildDiff.videoBench.buildVersion='92.0';
 assert.equal(sandbox.v8CompareEnvironments(base,buildDiff).status,'different');
 const report=makeReport({comparisonContext:{...makeReport().comparisonContext,environment:base}});
 const changed=makeReport({comparisonContext:{...makeReport().comparisonContext,environment:different}});
 assert.equal(sandbox.v8SameBenchmarkContext(sandbox.v8BenchmarkContextFromReport(report),sandbox.v8ParseBenchmarkFile(changed,'env-diff.json')[0]),true);
 assert.equal(sandbox.v8EnvironmentFilterMatches(base,different,'same'),false);
 assert.equal(sandbox.v8EnvironmentFilterMatches(base,different,'different'),true);
});

test('environment calibration fingerprint includes VideoBench build and measurement hardware',()=>{
 const base=cloneEnvironment(),build=cloneEnvironment(),arch=cloneEnvironment(),cpu=cloneEnvironment(),memory=cloneEnvironment();
 build.videoBench.buildVersion='92.0';arch.measurementEnvironment.os.architecture='arm64';
 cpu.measurementEnvironment.device.cpu='AMD Ryzen';memory.measurementEnvironment.device.deviceMemoryGB=32;
 const original=sandbox.v8MeasurementEnvironmentFingerprint(base);
 for(const env of [build,arch,cpu,memory])assert.notEqual(sandbox.v8MeasurementEnvironmentFingerprint(env),original);
});

test('different editing application names do not create a host-environment difference',()=>{
 const left=cloneEnvironment(),right=cloneEnvironment();
 left.exportEnvironment.targetApplication.name='DaVinci Resolve';left.exportEnvironment.targetApplication.version='20.1';
 right.exportEnvironment.targetApplication.name='Premiere Pro';right.exportEnvironment.targetApplication.version='25.1';
 assert.equal(sandbox.v8CompareEnvironments(left,right).status,'same');
 const sameAppDifferentVersion=JSON.parse(JSON.stringify(left));sameAppDifferentVersion.exportEnvironment.targetApplication.version='19.0';
 assert.equal(sandbox.v8CompareEnvironments(left,sameAppDifferentVersion).status,'different');
});

test('malformed v2 environment metadata is rejected during import',()=>{
 const environment=cloneEnvironment();environment.measurementEnvironment.os.version=11;
 const report=makeReport({comparisonContext:{...makeReport().comparisonContext,environment}});
 assert.throws(()=>sandbox.v8ParseBenchmarkFile(report,'invalid-env.json'),/検証環境情報の形式が不正/);
});

test('environment adjustment requires a fixed measurement environment and identical application version',()=>{
 const envA=cloneEnvironment(),envB=cloneEnvironment();
 envA.exportEnvironment.os.name='Windows';envA.exportEnvironment.device.model='Export Machine A';
 envB.exportEnvironment.os.name='macOS';envB.exportEnvironment.os.version='15.2';envB.exportEnvironment.device.model='Export Machine B';
 const base=makeReport({software:'Test Editor',comparisonContext:{...makeReport().comparisonContext,environment:envA}});
 const candidate=makeReport({analysisId:'candidate-run-1',software:'Test Editor',summary:{overallScore:96},comparisonContext:{...makeReport().comparisonContext,environment:envB}});
 const current=sandbox.v8ParseBenchmarkFile(base,'base.json')[0],candidateRecord=sandbox.v8ParseBenchmarkFile(candidate,'candidate.json')[0],runs=[];
 [98,98.1,97.9].forEach((score,index)=>runs.push({...current,id:'base-'+index,overallScore:score}));
 [96,96.1,95.9].forEach((score,index)=>runs.push({...candidateRecord,id:'candidate-'+index,overallScore:score}));
 const adjustment=sandbox.v8EstimateEnvironmentAdjustment(current,candidateRecord,runs);
 assert.ok(adjustment);assert.equal(adjustment.baselineCount,4);assert.equal(adjustment.comparisonCount,3);
 assert.equal(adjustment.appliedDelta,1);assert.equal(adjustment.adjustedScore,97);assert.equal(adjustment.experimental,true);
 assert.equal(candidateRecord.overallScore,96);
 assert.equal(sandbox.v8EstimateEnvironmentAdjustment(current,candidateRecord,runs.slice(0,5)),null);
 const differentVersion=JSON.parse(JSON.stringify(candidateRecord));
 differentVersion.environment.exportEnvironment.targetApplication.version='25.2';
 assert.equal(sandbox.v8EstimateEnvironmentAdjustment(current,differentVersion,runs),null);
 const differentMeasurement=JSON.parse(JSON.stringify(candidateRecord));
 differentMeasurement.environment.measurementEnvironment.device.model='Different Measurement Device';
 assert.equal(sandbox.v8EstimateEnvironmentAdjustment(current,differentMeasurement,runs),null);
});
test('environment adjustment caps at one point and rejects unstable calibration groups',()=>{
 const envA=cloneEnvironment(),envB=cloneEnvironment();
 envA.exportEnvironment.device.model='Machine A';
 envB.exportEnvironment.device.model='Machine B';envB.exportEnvironment.os.name='macOS';envB.exportEnvironment.os.version='15.2';
 const make=(environment,id,score)=>sandbox.v8ParseBenchmarkFile(makeReport({
  analysisId:id,software:'Test Editor',summary:{overallScore:score},
  comparisonContext:{...makeReport().comparisonContext,environment}
 }),id+'.json')[0];
 const current=make(envA,'cal-current',99),candidate=make(envB,'cal-candidate',94);
 const runs=[make(envA,'a1',99),make(envA,'a2',99.1),make(envA,'a3',98.9),make(envB,'b1',94),make(envB,'b2',94.1),make(envB,'b3',93.9)];
 const result=sandbox.v8EstimateEnvironmentAdjustment(current,candidate,runs);
 assert.equal(result.appliedDelta,1);assert.equal(result.capApplied,true);
 const unstable=[make(envA,'u1',90),make(envA,'u2',94),make(envA,'u3',99),make(envB,'u4',94),make(envB,'u5',94.1),make(envB,'u6',93.9)];
 assert.equal(sandbox.v8EstimateEnvironmentAdjustment(current,candidate,unstable),null);
});

test('environment details controls remain collapsed and compact in the comparison card',()=>{
 const panel=html.slice(html.indexOf('id="v8RelativeBenchmark"'),html.indexOf('</section>',html.indexOf('id="v8RelativeBenchmark"')));
 assert.match(panel,/<details class="v8-environment-details"/);assert.match(panel,/<select id="v8EnvironmentFilter"/);assert.match(panel,/<input id="v8EnvironmentAdjustmentEnabled" type="checkbox"/);
 assert.match(html,/environment:await v8CollectEnvironmentMetadata\(p\.software\)/);
 assert.match(html,/schema:'VEBL-Verification-Environment-2.0'/);
 assert.match(html,/measurementEnvironment:\{/);
 assert.match(html,/exportEnvironment:\{/);
 assert.doesNotMatch(html,/schema:'VEBL-Verification-Environment-1.0'/);assert.match(html,/verificationEnvironment/);
 assert.match(html,/adjustment\?'（補正）':''/);
 assert.match(html,/body\.vebl-theme-dark \.v8-environment-fields input/);
});

test('VEBL-Analysis-Report-2.0 is imported as a single report', () => {
  const records = sandbox.v8ParseBenchmarkFile(makeReport(), 'report-v2.json');
  assert.equal(records.length, 1);
  assert.equal(records[0].sourceSchema, 'VEBL-Analysis-Report-2.0');
  assert.equal(records[0].overallScore, 98.5);
  assert.equal(records[0].conditions.sampleCount, 16);
  assert.equal(records[0].environment.migration.sourceSchema, 'legacy-flat-environment');
  assert.equal(records[0].environment.exportEnvironment.device.model, '');
});

test('legacy V8 scoreReport wrapper remains importable', () => {
  const legacy = makeReport({ schema: 'VEBL-V8-ScoringCalibration-1.0' });
  const records = sandbox.v8ParseBenchmarkFile({
    scoreReport: legacy,
    calibration: { schema: 'VEBL-V8-SyntheticCalibration-1.0' }
  }, 'legacy-v8.json');
  assert.equal(records.length, 1);
  assert.equal(records[0].sourceSchema, 'VEBL-V8-ScoringCalibration-1.0');
});

test('legacy V9 report remains importable', () => {
  const legacy = makeReport({ schema: 'VEBL-V9-TemporalScoringExtension-1.0' });
  const records = sandbox.v8ParseBenchmarkFile(legacy, 'legacy-v9.json');
  assert.equal(records.length, 1);
  assert.equal(records[0].sourceSchema, 'VEBL-V9-TemporalScoringExtension-1.0');
});

test('unknown report schemas are rejected', () => {
  assert.throws(
    () => sandbox.v8ParseBenchmarkFile(makeReport({ schema: 'UNKNOWN-REPORT-9.9' }), 'unknown.json'),
    /未対応のレポート形式/
  );
});

test('exported benchmark collections preserve conditions when re-imported', () => {
  const report = makeReport();
  const before = sandbox.v8ParseBenchmarkFile(report, 'report-v2.json');
  const collection = {
    schema: 'VEBL-Benchmark-Collection-1.0',
    createdAt: '2026-12-08T00:01:00.000Z',
    records: before
  };
  const after = sandbox.v8ParseBenchmarkFile(collection, 'collection.json');
  assert.equal(after.length, 1);
  assert.equal(after[0].conditions.sampleCount, 16);
  assert.equal(
    sandbox.v8SameBenchmarkContext(sandbox.v8BenchmarkContextFromReport(report), after[0]),
    true
  );
});

test('reference SHA-256 must be exactly 64 hexadecimal characters', () => {
  const report = makeReport();
  const valid = sandbox.v8ParseBenchmarkFile(report, 'valid.json')[0];
  const invalid = { ...valid, reference: { ...valid.reference, sha256: 'abc' } };
  const context = sandbox.v8BenchmarkContextFromReport(report);
  assert.equal(sandbox.v8SameBenchmarkContext(context, valid), true);
  assert.equal(sandbox.v8SameBenchmarkContext(context, invalid), false);
});

test('sampling-plan and output mismatches are excluded from same-condition comparisons', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'report-v2.json')[0];
  const current = sandbox.v8BenchmarkContextFromReport(report);
  const wrongSampleCount = {
    ...record,
    conditions: { ...record.conditions, sampleCount: 32 }
  };
  const wrongCodec = {
    ...record,
    output: { ...record.output, codec: 'hevc' }
  };
  assert.equal(sandbox.v8SameBenchmarkContext(current, wrongSampleCount), false);
  assert.equal(sandbox.v8SameBenchmarkContext(current, wrongCodec), false);
});

test('compatible reports have no exclusion reasons', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'same.json')[0];
  assert.equal(sandbox.v8BenchmarkMismatchReasons(sandbox.v8BenchmarkContextFromReport(report), record).length, 0);
});

test('sample-count differences are reported explicitly', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'different-count.json')[0];
  record.conditions = {
    ...record.conditions,
    sampleCount: 32,
    sceneSampleCounts: record.conditions.sceneSampleCounts.map(item => ({ ...item, samples: item.samples * 2 }))
  };
  const reasons = sandbox.v8BenchmarkMismatchReasons(sandbox.v8BenchmarkContextFromReport(report), record);
  assert.ok(reasons.includes('総サンプル数不一致'));
});

test('codec differences are reported explicitly', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'different-codec.json')[0];
  record.output = { ...record.output, codec: 'hevc' };
  const reasons = sandbox.v8BenchmarkMismatchReasons(sandbox.v8BenchmarkContextFromReport(report), record);
  assert.ok(reasons.includes('codec不一致'));
});

test('missing measurement conditions are reported explicitly', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'missing-conditions.json')[0];
  record.conditions = null;
  const reasons = sandbox.v8BenchmarkMismatchReasons(sandbox.v8BenchmarkContextFromReport(report), record);
  assert.ok(reasons.includes('分析条件情報不足'));
});

test('relative comparison returns no records when no comparison dataset is registered', () => {
  sandbox.v8State.benchmarks = [];
  assert.equal(sandbox.v8RelativeBenchmarkRecords(makeReport()).length, 0);
});

test('relative comparison includes only exact same-condition records', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(
    makeReport({ analysisId: 'analysis-test-competitor', software: 'Other Editor', summary: { overallScore: 97.2 } }),
    'competitor.json'
  )[0];
  sandbox.v8State.benchmarks = [record];
  assert.equal(sandbox.v8RelativeBenchmarkRecords(report).length, 1);
});

test('report version and scoring model are separately visible in the GUI and CSV', () => {
  assert.match(html, /レポート形式：\$\{r\.schema/);
  assert.match(html, /採点モデルID：\$\{r\.scoreModel/);
  assert.match(html, /legacyScoreSchema','変換元schema/);
  assert.match(html, /VEBL_Analysis_Report_v2\.csv/);
  assert.match(html, /VEBL_Analysis_Report_v2\.json/);
});

test('comparison UI keeps a 0–100 horizontal-chart placeholder when no comparison data exists', () => {
  const referenceRows = sandbox.__V8_REFERENCE_BENCHMARKS.splice(0);
  try {
    sandbox.v8State.benchmarks = [];
    sandbox.v8RenderRelativeBenchmark(makeReport());
    assert.equal(elements.v8RelativeSource.textContent, '比較データなし');
    assert.equal(elements.v8RelativeChartWrap.hidden, false);
    assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), false);
    assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), true);
    assert.equal(elements.v8RelativeChartLegend.classList.contains('hidden'), true);
  } finally {
    sandbox.__V8_REFERENCE_BENCHMARKS.push(...referenceRows);
  }
  const panel = html.slice(html.indexOf('id="v8RelativeBenchmark"'), html.indexOf('</section>', html.indexOf('id="v8RelativeBenchmark"')));
  assert.ok(panel.includes('<span>0</span><span>25</span><span>50</span><span>75</span><span>100</span>'));
  assert.doesNotMatch(panel, /順位|中央値|平均|最高値との差|95〜100/);
});

test('V68 reference rows remain visible when the current report has no overall score', () => {
  sandbox.v8State.benchmarks = [];
  elements.v8RelativeBenchmarkChart.drawnText = [];
  sandbox.v8RenderRelativeBenchmark(makeReport({ summary: { overallScore: null } }));

  assert.equal(elements.v8RelativeSource.textContent, '比較対象のみ');
  assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), false);
  assert.ok(elements.v8RelativeChartLegend.textContent.includes('比較対象'));
  assert.equal(elements.v8RelativeChartLegend.textContent.includes('V68参考値'), false);
  assert.ok(elements.v8RelativeChartNote.textContent.includes('今回の総合スコアは未算出'));
  const labels = elements.v8RelativeBenchmarkChart.drawnText.filter(text =>
    ['Canva（V68参考）', 'Weilo（V68参考）', '今回の結果'].includes(text)
  );
  assert.deepEqual(labels, ['Weilo（V68参考）', 'Canva（V68参考）']);
});

test('current result is included with Canva and Weilo and all bars are sorted by descending score', () => {
  sandbox.v8State.benchmarks = [];
  elements.v8RelativeBenchmarkChart.drawnText = [];
  const report = makeReport({ summary: { overallScore: 99.25 } });
  sandbox.v8RenderRelativeBenchmark(report);
  assert.equal(elements.v8RelativeSource.textContent, '今回＋比較対象');
  assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), false);
  assert.ok(elements.v8RelativeChartLegend.textContent.includes('今回の結果'));
  assert.ok(elements.v8RelativeChartLegend.textContent.includes('比較対象'));
  assert.equal(elements.v8RelativeChartLegend.textContent.includes('V68参考値'), false);
  const labels = elements.v8RelativeBenchmarkChart.drawnText.filter(text =>
    ['今回の結果', 'Canva（V68参考）', 'Weilo（V68参考）'].includes(text)
  );
  assert.deepEqual(labels, ['Weilo（V68参考）', '今回の結果', 'Canva（V68参考）']);
  const relativeBars = elements.v8RelativeBenchmarkChart.rectangles.filter(rect =>
    rect.height === 14 && rect.fillStyle === '#0f8a78' || rect.height === 14 && rect.fillStyle === '#8da49a'
  );
  assert.equal(relativeBars.filter(rect => rect.fillStyle === '#0f8a78').length, 1);
  assert.ok(relativeBars.filter(rect => rect.fillStyle === '#8da49a').length >= 2);
  assert.ok(elements.v8RelativeChartNote.textContent.includes('同一条件での性能順位を示すものではありません'));
});

test('strict same-condition competitors and reference benchmarks are all retained and sorted', () => {
  const report = makeReport({ summary: { overallScore: 98.5 } });
  const comparators = [
    makeReport({ analysisId: 'high-score', software: 'High Editor', summary: { overallScore: 99.8 } }),
    makeReport({ analysisId: 'mid-score', software: 'Mid Editor', summary: { overallScore: 99.3 } }),
    makeReport({ analysisId: 'low-score', software: 'Low Editor', summary: { overallScore: 97.1 } }),
    makeReport({ analysisId: 'extra-score', software: 'Extra Editor', summary: { overallScore: 99.6 } })
  ];
  sandbox.v8State.benchmarks = comparators.flatMap((item, index) =>
    sandbox.v8ParseBenchmarkFile(item, 'comparator-' + index + '.json')
  );
  elements.v8RelativeBenchmarkChart.drawnText = [];
  sandbox.v8RenderRelativeBenchmark(report);
  const order = elements.v8RelativeBenchmarkChart.drawnText.filter(text =>
    ['High Editor', 'Extra Editor', 'Weilo（V68参考）', 'Mid Editor', 'Canva（V68参考）', '今回の結果', 'Low Editor'].includes(text)
  );
  assert.deepEqual(order, [
    'High Editor', 'Extra Editor', 'Weilo（V68参考）', 'Mid Editor',
    'Canva（V68参考）', '今回の結果', 'Low Editor'
  ]);
  assert.equal(order.length, 7);
});

test('V68 Canva and Weilo references are excluded from strict current-model comparison', () => {
  sandbox.v8State.benchmarks = [];
  const report = makeReport();
  const context = sandbox.v8BenchmarkContextFromReport(report);
  assert.equal(sandbox.__V8_REFERENCE_BENCHMARKS.length, 2);
  assert.equal(sandbox.__V8_REFERENCE_BENCHMARKS.every(row => row.referenceOnly === true), true);
  assert.equal(sandbox.v8SameBenchmarkContext(context, sandbox.__V8_REFERENCE_BENCHMARKS[0]), false);
  assert.equal(sandbox.v8SameBenchmarkContext(context, sandbox.__V8_REFERENCE_BENCHMARKS[1]), false);
  assert.equal(sandbox.v8RelativeBenchmarkRecords(report).length, 0);
});

test('same-condition data reveals actual horizontal bars and measured values only', () => {
  const report = makeReport();
  const comparator = makeReport({ analysisId: 'analysis-test-comparator', software: 'Other Editor', summary: { overallScore: 97.25 } });
  sandbox.v8State.benchmarks = sandbox.v8ParseBenchmarkFile(comparator, 'comparator.json');
  sandbox.v8RenderRelativeBenchmark(report);
  assert.equal(elements.v8RelativeSource.textContent, '今回＋比較対象');
  assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), false);
  assert.equal(elements.v8RelativeChartLegend.classList.contains('hidden'), false);
  const draw = sliceBetween('function v8DrawComparisonRankingList(', 'function v8RelativeBenchmarkRecords');
  assert.ok(draw.includes('const ticks=[0,25,50,75,100]'));
  assert.ok(draw.includes('row.overallScore.toFixed(2)'));
  assert.doesNotMatch(draw, /median|順位/);
  assert.ok(draw.includes('row.isCurrent?palette.currentBar:palette.otherBar'));
  assert.doesNotMatch(draw, /referenceBar|referenceLabel/);
});


test('current analysis output is temporary and is removed without changing registered comparison data', () => {
  const comparator = makeReport({
    analysisId: 'temporary-comparator',
    software: 'Registered Editor',
    summary: { overallScore: 97.2 }
  });
  sandbox.v8State.benchmarks = sandbox.v8ParseBenchmarkFile(comparator, 'registered.json');
  const registeredIds = Array.from(sandbox.v8State.benchmarks, record => record.id);
  const current = makeReport({ summary: { overallScore: 98.5 } });
  sandbox.v8State.scoreReport = current;

  elements.v8RelativeBenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.rectangles = [];
  sandbox.v8RenderRelativeBenchmark(current);
  sandbox.v8RenderBenchmarkComparison(current);

  assert.ok(elements.v8RelativeBenchmarkChart.drawnText.includes('今回の結果'));
  assert.ok(elements.v8RelativeChartNote.textContent.includes('一時表示'));
  assert.ok(elements.v8RelativeChartNote.textContent.includes('登録・保存されません'));
  assert.ok(elements.v8BenchmarkChartNote.textContent.includes('一時表示'));
  assert.deepEqual(Array.from(sandbox.v8State.benchmarks, record => record.id), registeredIds);

  elements.v8RelativeBenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.rectangles = [];
  assert.equal(sandbox.__veblClearTemporaryScoreReport(), true);

  assert.equal(sandbox.v8State.scoreReport, null);
  assert.equal(elements.v8ScoreResults.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.drawnText.includes('今回の結果'), false);
  assert.ok(elements.v8RelativeBenchmarkChart.drawnText.includes('Canva（V68参考）'));
  assert.equal(
    elements.v8BenchmarkChart.rectangles.filter(rect => rect.height === 14 && ['#0f8a78', '#8da49a'].includes(rect.fillStyle)).length,
    0
  );
  assert.deepEqual(Array.from(sandbox.v8State.benchmarks, record => record.id), registeredIds);
});

test('starting a new measurement, rebuilding the score report or resetting clears the temporary current result', () => {
  assert.match(html, /window\.__veblClearTemporaryScoreReport\?\.\(\);/);
  assert.match(html, /\$\('v8BuildScores'\)\.addEventListener\('click',async\(\)=>\{v8ClearTemporaryScoreReport\(\);try\{/);
  assert.match(html, /\$\('v8Reset'\)\.addEventListener\('click',\(\)=>\{v8State\.calibration=null;v8ClearTemporaryScoreReport\(\);/);
});

test('detailed comparison chart includes the current output in teal and sorts all bars by score descending', () => {
  const report = makeReport({ summary: { overallScore: 98.5 } });
  const comparators = [
    makeReport({ analysisId: 'detail-high', software: 'High Editor', summary: { overallScore: 99.8 } }),
    makeReport({ analysisId: 'detail-low', software: 'Low Editor', summary: { overallScore: 97.1 } })
  ];
  sandbox.v8State.benchmarks = comparators.flatMap((item, index) =>
    sandbox.v8ParseBenchmarkFile(item, 'detail-comparator-' + index + '.json')
  );
  elements.v8BenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.rectangles = [];

  sandbox.v8RenderBenchmarkComparison(report);

  const labels = elements.v8BenchmarkChart.drawnText.filter(text =>
    ['High Editor', '今回：Test Editor', 'Low Editor'].includes(text)
  );
  assert.deepEqual(labels, ['High Editor', '今回：Test Editor', 'Low Editor']);

  const bars = elements.v8BenchmarkChart.rectangles.filter(rect =>
    rect.height === 14 && (rect.fillStyle === '#0f8a78' || rect.fillStyle === '#8da49a')
  );
  assert.equal(bars.filter(rect => rect.fillStyle === '#0f8a78').length, 1);
  assert.ok(bars.filter(rect => rect.fillStyle === '#8da49a').length >= 2);
  assert.ok(elements.v8BenchmarkChartNote.textContent.includes('スコアの高い順'));
  assert.ok(elements.v8BenchmarkChartNote.textContent.includes('今回の出力（ティール色）'));
});

test('detailed comparison chart does not invent a current-output bar when the score is N/A', () => {
  const report = makeReport({ summary: { overallScore: null } });
  sandbox.v8State.benchmarks = [];
  elements.v8BenchmarkChart.drawnText = [];
  elements.v8BenchmarkChart.rectangles = [];

  sandbox.v8RenderBenchmarkComparison(report);

  assert.ok(elements.v8BenchmarkChart.drawnText.includes('比較データなし'));
  assert.equal(
    elements.v8BenchmarkChart.rectangles.filter(rect => rect.height === 14 && ['#0f8a78', '#8da49a'].includes(rect.fillStyle)).length,
    0
  );
  assert.ok(elements.v8BenchmarkChartNote.textContent.includes('今回の棒は表示していません'));
});

test('Easy results show the existing relative comparison before the collapsed detailed report', () => {
  assert.ok(html.indexOf('id="veblQuickResult"') < html.indexOf('id="v8RelativeBenchmark"'));
  assert.ok(html.indexOf('id="v8RelativeBenchmark"') < html.indexOf('id="veblDetailedResults"'));
  assert.match(html, /id="veblQuickCompareImport"/);
  assert.match(html, /id="veblQuickOpenBenchmarkImport"/);
  assert.match(html, /veblDetailedResults'\)\?\.setAttribute\('open',''\)/);
  assert.match(html, /v8BenchmarkFiles'\)\?\.click\(\)/);
  assert.match(html, /#veblQuickResult \.v8-relative-benchmark/);
});

test('both modes use a single fixed comparison view and read scores from the completed report', () => {
  assert.equal(html.split('id="v8RelativeBenchmark"').length,2);
  assert.doesNotMatch(html,/quickRelativeOriginalParent|placeQuickRelativeBenchmark/);
  const view=sliceBetween('function updateQuickResult(){','function install()');
  assert.match(view,/getLastReport/);
  assert.doesNotMatch(view,/getElementById\('overallScore'/);
});

function loadMediaAdapterForTest(options = {}) {
  const match = html.match(/<script data-runtime-module="runtime\/01i_html_video_media_adapter\.js">([\s\S]*?)<\/script>/);
  assert.ok(match, 'HTML video media adapter script must exist');
  const window = { VEBL: Object.create(null) };
  const sandbox = { window, Promise, setTimeout, clearTimeout, AbortController };
  vm.createContext(sandbox);
  vm.runInContext(match[1], sandbox, { filename: 'index.html#html-video-media-adapter' });

  class FakeVideo {
    constructor(config = {}) {
      this.listeners = new Map();
      this.callbacks = new Map();
      this.callbackSequence = 0;
      this.callbackRequestCount = 0;
      this.staleFrameCallbacks = Number(config.staleFrameCallbacks) || 0;
      this.onlyFirstCallback = config.onlyFirstCallback === true;
      this.presentedTime = config.presentedTime ?? null;
      this.ignoreSeek = config.ignoreSeek === true;
      this.emitSeeked = config.emitSeeked === true;
      this._currentTime = 0;
      this.duration = 120;
      this.readyState = 2;
      this.networkState = 1;
      this.videoWidth = 2;
      this.videoHeight = 2;
      this.paused = true;
      this.seeking = false;
      this.isConnected = true;
      this.seekable = { length: 1, start: () => 0, end: () => 120 };
      if (config.noRvf !== true) {
        this.requestVideoFrameCallback = callback => {
          const id = ++this.callbackSequence;
          const requestIndex = ++this.callbackRequestCount;
          this.callbacks.set(id, { callback, requestIndex });
          if (!this.onlyFirstCallback || requestIndex === 1) setTimeout(() => this.flushFrame(id), 0);
          return id;
        };
        this.cancelVideoFrameCallback = id => this.callbacks.delete(id);
      }
    }
    get currentTime() { return this._currentTime; }
    set currentTime(value) {
      if (this.ignoreSeek) {
        this.seeking = true;
        return;
      }
      this._currentTime = Number(value);
      this.seeking = false;
      if (this.emitSeeked) queueMicrotask(() => this.dispatch('seeked'));
    }
    addEventListener(name, callback) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set());
      this.listeners.get(name).add(callback);
    }
    removeEventListener(name, callback) {
      this.listeners.get(name)?.delete(callback);
    }
    dispatch(name) {
      for (const callback of [...(this.listeners.get(name) || [])]) callback({ type: name });
    }
    flushFrame(id) {
      const pending = this.callbacks.get(id);
      if (!pending) return;
      this.callbacks.delete(id);
      const mediaTime = pending.requestIndex <= this.staleFrameCallbacks
        ? 0
        : (this.presentedTime === null ? this.currentTime : this.presentedTime);
      pending.callback(0, {
        mediaTime,
        presentedFrames: ++this.callbackSequence,
        width: this.videoWidth,
        height: this.videoHeight
      });
    }
    pause() { this.paused = true; }
  }

  class FakeCanvas {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.context = {
        fillStyle: '',
        fillRect() {},
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray(this.width * this.height * 4) })
      };
    }
    getContext() { return this.context; }
  }

  const document = {
    createElement: type => type === 'canvas' ? new FakeCanvas() : new FakeVideo(),
    body: { appendChild() {} },
    documentElement: { appendChild() {} }
  };
  const api = window.VEBL.htmlVideoMediaAdapter.create({
    document,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    captureTimeoutMs: options.captureTimeoutMs ?? 30,
    seekTimeoutMs: options.seekTimeoutMs ?? 15
  });
  return { api, FakeVideo };
}

test('seek completion event is missing but the strict presented frame is verified', async () => {
  const target = 1750 / 30;
  const { api, FakeVideo } = loadMediaAdapterForTest();
  const video = new FakeVideo({ emitSeeked: false });
  const handle = await api.attach(video, { role: 'reference' });
  const frame = await api.capture(handle, target, {
    width: 1, height: 1, strictTimestamp: true, fps: 30
  });
  assert.equal(frame.audit.status, 'verified');
  assert.equal(frame.audit.method, 'requestVideoFrameCallback.mediaTime');
  assert.equal(frame.audit.verificationReason, null);
  assert.ok(Math.abs(frame.audit.mediaTime - target) < 0.001);
});

test('seek fallback does not bypass strict presented-frame timestamp validation', async () => {
  const target = 1750 / 30;
  const { api, FakeVideo } = loadMediaAdapterForTest();
  const video = new FakeVideo({ presentedTime: target + 0.1 });
  const handle = await api.attach(video, { role: 'reference' });
  await assert.rejects(
    api.capture(handle, target, {
      width: 1, height: 1, strictTimestamp: true, fps: 30
    }),
    error => error.code === 'PRESENTED_FRAME_TIMEOUT'
      && error.role === 'reference'
      && error.targetTime === target
      && error.diagnostics?.callbackCount > 12
      && error.diagnostics?.lastPresentedMediaTime === target + 0.1
  );
});

test('non-strict capture keeps requesting callbacks beyond six stale frames', async () => {
  const target = 0.35;
  const { api, FakeVideo } = loadMediaAdapterForTest({ captureTimeoutMs: 120, seekTimeoutMs: 120 });
  const video = new FakeVideo({ staleFrameCallbacks: 6 });
  const handle = await api.attach(video, { role: 'export' });
  const frame = await api.capture(handle, target, { width: 1, height: 1, strictTimestamp: false, fps: 30 });
  assert.equal(video.callbackRequestCount, 7);
  assert.equal(frame.audit.status, 'unverified');
  assert.ok(Math.abs(frame.audit.mediaTime - target) < 0.001);
});

test('strict capture continues beyond twelve stale callbacks and verifies the exact frame', async () => {
  const target = 1750 / 30;
  const { api, FakeVideo } = loadMediaAdapterForTest({ captureTimeoutMs: 120, seekTimeoutMs: 120 });
  const video = new FakeVideo({ staleFrameCallbacks: 12 });
  const handle = await api.attach(video, { role: 'export' });
  const frame = await api.capture(handle, target, { width: 1, height: 1, strictTimestamp: true, fps: 30 });
  assert.equal(video.callbackRequestCount, 13);
  assert.equal(frame.audit.status, 'verified');
  assert.equal(frame.audit.method, 'requestVideoFrameCallback.mediaTime');
  assert.ok(Math.abs(frame.audit.mediaTime - target) < 0.001);
});

test('strict capture accepts the planned frame-center timestamp from a single paused-video callback', async () => {
  const target = 10.5 / 30;
  const { api, FakeVideo } = loadMediaAdapterForTest({ captureTimeoutMs: 120, seekTimeoutMs: 20 });
  const video = new FakeVideo({ presentedTime: target, onlyFirstCallback: true });
  const handle = await api.attach(video, { role: 'export' });
  const frame = await api.capture(handle, target, {
    width: 1, height: 1, strictTimestamp: true, fps: 30
  });
  assert.equal(video.callbackRequestCount, 1);
  assert.equal(frame.audit.status, 'verified');
  assert.equal(frame.audit.method, 'requestVideoFrameCallback.mediaTime');
  assert.equal(frame.audit.timestampConvention, 'sample-center-time');
  assert.equal(frame.audit.callbackCount, 1);
});

test('active standalone presented-frame capture polls until verified or timed out', () => {
  const module = name => {
    const marker = '<script data-runtime-module="' + name + '">';
    const start = html.indexOf(marker);
    const end = html.indexOf('</script>', start + marker.length);
    assert.ok(start >= 0 && end > start, 'runtime module must exist: ' + name);
    return html.slice(start + marker.length, end);
  };
  const htmlAdapter = sliceBetween('const waitPresented=async(handle,targetTime', 'const capture=async(handle,time');
  const mediaAdapter = module('runtime/01i_html_video_media_adapter.js');
  const runner = module('runtime/01h_measurement_runner.js');
  const legacy = module('runtime/01_analysis_tools.js');
  const reproducibility = module('runtime/18_reproducibility_audit.js');

  assert.match(htmlAdapter, /requestNext\(\);/);
  assert.doesNotMatch(htmlAdapter, /callbackCount\s*<\s*(?:6|12)/);
  assert.match(mediaAdapter, /const waitPresented=async\(handle,targetTime/);
  assert.match(mediaAdapter, /const capturePresentedFingerprint=/);
  assert.doesNotMatch(mediaAdapter, /callbackCount\s*<\s*(?:6|12|16)/);
  assert.match(runner, /media\.capture\(referenceHandle,referenceTime/);
  assert.match(runner, /media\.capture\(exportHandle,exportTime/);
  assert.doesNotMatch(legacy, /function v70CaptureOnce|async function v70CaptureVerifiedWithRetry/);
  assert.match(legacy, /window\.__VEBL_V70_CAPTURE_API/);
  assert.match(reproducibility, /__VEBL_V70_CAPTURE_API/);
});
test('failed seek reports media diagnostics and keeps the measurement error actionable', async () => {
  const target = 1750 / 30;
  const { api, FakeVideo } = loadMediaAdapterForTest({ seekTimeoutMs: 10 });
  const video = new FakeVideo({ noRvf: true, ignoreSeek: true });
  const handle = await api.attach(video, { role: 'export' });
  await assert.rejects(
    api.capture(handle, target, { width: 1, height: 1, strictTimestamp: false }),
    error => error.code === 'SEEK_TIMEOUT'
      && error.role === 'export'
      && error.targetTime === target
      && /currentTime=0/.test(error.message)
      && /readyState=2/.test(error.message)
  );
});

test('measurement failures remain on the analysis screen until the user chooses to return', () => {
  const failure = sliceBetween('function showFailure(messageText=', 'function install()');
  assert.match(failure, /veblProgressScreen.*classList\.remove\('hidden'\)/);
  assert.match(failure, /veblProgressFailure.*classList\.remove\('hidden'\)/);
  assert.doesNotMatch(failure, /veblInputNotice/);
  assert.match(html, /id="veblFailureBackToInput"/);
  assert.match(html, /veblFailureBackToInput'\)\?\.addEventListener\('click',showInput\)/);
});
test('analysis report UI uses the shared VEBL teal theme tokens', () => {
  const match = html.match(/<style id="v8-vebl-theme-alignment">([\s\S]*?)<\/style>/);
  assert.ok(match, 'theme-alignment stylesheet must exist');
  assert.match(match[1], /--v8-report-surface:var\(--panel\)/);
  assert.match(match[1], /--v8-report-border:var\(--line\)/);
  assert.match(match[1], /#v8ScoreResults \.v8-report-overview/);
  assert.match(match[1], /#v8ScoreResults \.v8-report-nav a/);
});

test('analysis report UI defines a dedicated dark palette', () => {
  const match = html.match(/<style id="v8-vebl-theme-alignment">([\s\S]*?)<\/style>/);
  assert.ok(match);
  assert.match(match[1], /body\.vebl-two-screen\.vebl-theme-dark #v8ScoreResults/);
  assert.match(match[1], /#111c19/);
  assert.match(match[1], /#80d0b8/);
});

test('analysis report UI has responsive layouts for tablet and phone widths', () => {
  const match = html.match(/<style id="v8-vebl-theme-alignment">([\s\S]*?)<\/style>/);
  assert.ok(match);
  assert.match(match[1], /@media\(max-width:900px\)/);
  assert.match(match[1], /@media\(max-width:700px\)/);
  assert.match(match[1], /@media\(max-width:460px\)/);
});


test('report canvases refresh when the app theme changes in both result layouts', () => {
  assert.match(html, /v8InitEnhancedReportUI\.themeObserver=new MutationObserver/);
  assert.match(html, /attributeFilter:\['class'\]/);
  assert.match(html, /const details=\$\('v8ScoreResults'\),quick=\$\('veblQuickResult'\)/);
  assert.match(html, /const quickVisible=!!quick&&!quick\.classList\.contains\('hidden'\)/);
  assert.match(html, /v8RenderRelativeBenchmark\(report\)/);
});

test('Easy comparison slot uses the VEBL light and dark theme', () => {
  assert.match(html, /id="vebl-easy-theme-alignment"/);
  assert.match(html, /#veblQuickResult \.v8-relative-benchmark\{border-color:var\(--line\)/);
  assert.match(html, /vebl-theme-dark #veblQuickResult \.v8-relative-benchmark/);
  assert.match(html, /#veblQuickResult \.v8-relative-chart-legend i\.current\{background:#0f6868\}/);
});


test('uploaded Canva and Weilo results have a published standalone comparison chart', () => {
  const dir = path.join(__dirname, '..', 'docs', 'bench-results');
  const data = JSON.parse(fs.readFileSync(path.join(dir, 'canva-weilo-score-comparison-2026-12-08.json'), 'utf8'));
  const chart = fs.readFileSync(path.join(dir, 'canva-weilo-score-comparison-2026-12-08.html'), 'utf8');
  const svg = fs.readFileSync(path.join(dir, 'canva-weilo-score-comparison-2026-12-08.svg'), 'utf8');
  assert.equal(data.records.length, 2);
  assert.equal(data.records[0].software, 'Canva');
  assert.equal(data.records[1].software, 'Weilo');
  assert.ok(Math.abs(data.records[0].overallScore - 99.18988769209635) < 1e-10);
  assert.ok(Math.abs(data.records[1].overallScore - 99.36857946665542) < 1e-10);
  assert.equal(data.sharedConditions.reference.sha256, '6dadb504ff3886050e5b9a4f8c1c308608b62a61f47e5a5625804ece238eed37');
  assert.equal(data.comparability.strictOutputStreamEquivalenceVerified, false);
  assert.equal(data.records[0].categories.length, 6);
  assert.equal(data.records[1].categories.length, 6);
  assert.ok(chart.includes('canva-weilo-score-comparison-2026-12-08.svg'));
  assert.ok(svg.includes('VEBL 総合スコア'));
  assert.ok(html.includes('docs/bench-results/canva-weilo-score-comparison-2026-12-08.html'));
});


test('same-condition comparison sorts tied scores deterministically and skips invalid rows', () => {
  const report = makeReport({ summary: { overallScore: 98.5 } });
  const alpha = sandbox.v8ParseBenchmarkFile(makeReport({
    analysisId: 'tie-alpha', software: 'Alpha Editor', summary: { overallScore: 98.5 }
  }), 'alpha.json')[0];
  const beta = sandbox.v8ParseBenchmarkFile(makeReport({
    analysisId: 'tie-beta', software: 'Beta Editor', summary: { overallScore: 98.5 }
  }), 'beta.json')[0];
  const low = sandbox.v8ParseBenchmarkFile(makeReport({
    analysisId: 'tie-low', software: 'Low Editor', summary: { overallScore: 96.5 }
  }), 'low.json')[0];
  const invalid = { ...alpha, id: 'invalid-score', software: 'Invalid Score Editor', overallScore: NaN };
  const wrongOutputReport = makeReport({
    analysisId: 'wrong-output', software: 'Wrong Pixel Format',
    comparisonContext: {
      ...makeReport().comparisonContext,
      streams: { output: { ...output, pixelFormat: 'yuv422p' } }
    }
  });
  const wrongOutput = sandbox.v8ParseBenchmarkFile(wrongOutputReport, 'wrong-output.json')[0];
  sandbox.v8State.benchmarks = [alpha, beta, low, invalid, wrongOutput];
  elements.v8RelativeBenchmarkChart.drawnText = [];
  sandbox.v8RenderRelativeBenchmark(report);
  const labels = elements.v8RelativeBenchmarkChart.drawnText.filter(text =>
    ['今回の結果', 'Alpha Editor', 'Beta Editor', 'Low Editor', 'Invalid Score Editor', 'Wrong Pixel Format', 'Canva（V68参考）', 'Weilo（V68参考）'].includes(text)
  );
  assert.deepEqual(labels, [
    'Weilo（V68参考）', 'Canva（V68参考）', '今回の結果',
    'Alpha Editor', 'Beta Editor', 'Low Editor'
  ]);
});

test('missing output stream metadata is excluded from strict comparison with an explicit reason', () => {
  const report = makeReport();
  const record = sandbox.v8ParseBenchmarkFile(report, 'missing-output.json')[0];
  record.output = { ...record.output, codecProfile: '' };
  const reasons = sandbox.v8BenchmarkMismatchReasons(sandbox.v8BenchmarkContextFromReport(report), record);
  assert.ok(reasons.includes('出力ストリーム情報不足'));
  assert.equal(sandbox.v8SameBenchmarkContext(sandbox.v8BenchmarkContextFromReport(report), record), false);
});

function loadScoreReportRenderer(report) {
  const roots = Object.create(null);
  const created = [];
  const makeElement = tagName => {
    const element = {
      tagName: String(tagName || 'DIV').toUpperCase(),
      children: [], attributes: {}, listeners: Object.create(null), style: {},
      className: '', title: '', hidden: false, tabIndex: -1, scrolled: false,
      classList: {
        values: new Set(),
        add(name) { this.values.add(name); },
        remove(name) { this.values.delete(name); },
        contains(name) { return this.values.has(name); }
      },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      addEventListener(name, callback) {
        if (!this.listeners[name]) this.listeners[name] = [];
        this.listeners[name].push(callback);
      },
      appendChild(child) { this.children.push(child); return child; },
      append(...children) { this.children.push(...children); },
      scrollIntoView() { this.scrolled = true; }
    };
    let htmlValue = '', textValue = '';
    Object.defineProperty(element, 'innerHTML', {
      get() { return htmlValue; },
      set(value) {
        htmlValue = String(value); textValue = htmlValue.replace(/<[^>]*>/g, '');
        if (htmlValue === '') this.children = [];
      }
    });
    Object.defineProperty(element, 'textContent', {
      get() { return textValue; },
      set(value) { textValue = String(value); if (textValue === '') this.children = []; }
    });
    return element;
  };
  [
    'v8ScoreResults','v8OverallScore','v8SummaryCategories','v8SummaryItems',
    'v8SummaryCoverage','v8SummaryTemporal','v8OverallMeta','v8ReportCreatedAt',
    'v8ReportSoftware','v8ReportProfile','v8ReportReference','v8ReportOutput',
    'v8ReportHash','v8CategoryCards','v8ItemBody','v8ScoreNote','v8MethodDetails'
  ].forEach(id => { roots[id] = makeElement('DIV'); });
  const document = {
    createElement(tag) { const element = makeElement(tag); created.push(element); return element; },
    getElementById(id) { return Object.values(roots).concat(created).find(element => element.id === id) || null; }
  };
  const sandbox = {
    document, $: id => roots[id] || null,
    V8_CATEGORY_LABELS: {
      spatial: '空間画質', temporal: '時間方向', color: '色・階調',
      geometry: '幾何', rendering: '信号忠実度', stream: 'ストリーム'
    },
    enhancedReport: null,
    v8RenderEnvironmentEditor() {},
    v8RenderEnhancedReport(value) { sandbox.enhancedReport = value; }
  };
  vm.createContext(sandbox);
  vm.runInContext(sliceBetween('function v8RenderScoreReport(r){', 'function v8CalibrationFrame('),
    sandbox, { filename: 'index.html#score-report-renderer' });
  sandbox.v8RenderScoreReport(report);
  return { roots, created, sandbox };
}

test('score report GUI renders report values and category cards navigate to item details', () => {
  const report = makeReport({
    createdAt: '2026-12-08T12:34:56.000Z',
    summary: {
      overallScore: 98.7654321, applicableCategories: 5, totalCategories: 6,
      applicableItems: 17, totalItems: 19, frameCoverage: 99.5, temporalExtensionApplied: true
    },
    categories: [
      { key: 'spatial', label: '空間画質', score: 97.89, weight: 0.28, applicableGroups: 3 }
    ],
    items: [
      { key: 'blur', n: 2, cat: 'spatial', label: 'ぼけ', score: 96.789, detail: 'severity=0.03', status: '測定済み' }
    ],
    comparisonContext: {
      ...makeReport().comparisonContext,
      reference: { name: 'master.mp4', size: 23200000, sha256: 'a'.repeat(64) },
      output: { name: 'result.mp4', size: 12000000 },
      streams: { output: { ...output, codec: 'h264', pixelFormat: 'yuv420p', width: 1920, height: 1080 } }
    }
  });
  const { roots, created, sandbox } = loadScoreReportRenderer(report);
  assert.equal(roots.v8OverallScore.textContent, '98.8');
  assert.match(roots.v8OverallScore.title, /98\.765432100/);
  assert.equal(roots.v8SummaryCategories.textContent, '5/6');
  assert.equal(roots.v8SummaryItems.textContent, '17/19');
  assert.equal(roots.v8SummaryCoverage.textContent, '99.5%');
  assert.equal(roots.v8SummaryTemporal.textContent, '適用');
  assert.match(roots.v8OverallMeta.textContent, /VEBL-Analysis-Report-2.0/);
  assert.ok(roots.v8ReportOutput.textContent.includes('h264'));
  assert.ok(roots.v8ReportOutput.textContent.includes('High'));
  assert.ok(roots.v8ReportOutput.textContent.includes('yuv420p'));
  assert.ok(roots.v8ReportOutput.textContent.includes('1920×1080'));
  assert.ok(roots.v8ReportOutput.textContent.includes('30 fps'));
  assert.ok(roots.v8ReportOutput.textContent.includes('20.00 Mbps'));
  assert.equal(roots.v8ItemBody.children[0].id, 'v8-item-blur');
  assert.equal(roots.v8ItemBody.children[0].children[3].textContent, '96.8');
  const card = roots.v8CategoryCards.children[0];
  assert.equal(card.attributes.role, 'link');
  assert.equal(card.tabIndex, 0);
  assert.match(card.attributes['aria-label'], /検査項目詳細へ移動/);
  card.listeners.click[0]();
  assert.equal(created.find(element => element.id === 'v8-item-blur').scrolled, true);
  assert.equal(sandbox.enhancedReport, report);
});

test('score report GUI preserves N/A instead of rendering missing values as zero', () => {
  const report = makeReport({
    summary: {
      overallScore: null, applicableCategories: 0, totalCategories: 6,
      applicableItems: 0, totalItems: 19, frameCoverage: null, temporalExtensionApplied: false
    },
    categories: [
      { key: 'spatial', label: '空間画質', score: null, weight: 0.28, applicableGroups: 0 }
    ],
    items: [
      { key: 'blur', n: 2, cat: 'spatial', label: 'ぼけ', score: null, detail: '信号不足', status: '対象外' }
    ],
    comparisonContext: {
      ...makeReport().comparisonContext,
      streams: { output: {} }
    }
  });
  const { roots } = loadScoreReportRenderer(report);
  assert.equal(roots.v8OverallScore.textContent, 'N/A');
  assert.equal(roots.v8SummaryCoverage.textContent, 'N/A');
  assert.ok(roots.v8ReportOutput.textContent.includes('codec未取得'));
  assert.ok(roots.v8ReportOutput.textContent.includes('codec profile未取得'));
  assert.ok(roots.v8ReportOutput.textContent.includes('pixel format未取得'));
  assert.ok(roots.v8ReportOutput.textContent.includes('fps未取得'));
  assert.ok(roots.v8ReportOutput.textContent.includes('bitrate未取得'));
  assert.match(roots.v8CategoryCards.children[0].innerHTML, /未測定|N\/A/);
  assert.equal(roots.v8ItemBody.children[0].children[3].textContent, 'N/A');
});

test('six-category radar overlays exact-condition comparison rows and labels the series', () => {
  const radarSource = sliceBetween('function v8RenderRadar(report){', 'function v8RenderDegradation(report){');
  const strokes = [];
  const ctx = {
    clearRect(){}, fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){}, fill(){},
    stroke(){ strokes.push(this.strokeStyle); }, fillText(){}, arc(){}
  };
  const legend = {
    children: [],
    set textContent(value) { this._textContent = String(value); if (value === '') this.children = []; },
    get textContent() { return this._textContent || ''; },
    appendChild(child) { this.children.push(child); }
  };
  const canvas = { width: 760, height: 520, getContext: () => ctx };
  const record = {
    software: 'Same-condition Editor', overallScore: 99,
    categories: [
      { key: 'spatial', score: 99 }, { key: 'temporal', score: 98 },
      { key: 'color', score: 97 }, { key: 'geometry', score: 96 },
      { key: 'rendering', score: 95 }, { key: 'stream', score: 94 }
    ]
  };
  const sandbox = {
    $: id => id === 'v8RadarCanvas' ? canvas : id === 'v8RadarLegend' ? legend : null,
    document: {
      body: { classList: { contains: () => false } },
      createElement: () => ({ children: [], style: {}, append(...items) { this.children.push(...items); } })
    },
    v8RelativeBenchmarkRecords: () => [record]
  };
  vm.createContext(sandbox);
  vm.runInContext(radarSource, sandbox, { filename: 'index.html#radar-renderer' });
  sandbox.v8RenderRadar({
    summary: { overallScore: 98 },
    categories: [
      { key: 'spatial', label: '空間画質', score: 98, weight: 0.28 },
      { key: 'temporal', label: '時間方向', score: 98, weight: 0.22 },
      { key: 'color', label: '色・階調', score: 98, weight: 0.20 },
      { key: 'geometry', label: '幾何', score: 98, weight: 0.10 },
      { key: 'rendering', label: '信号忠実度', score: 98, weight: 0.10 },
      { key: 'stream', label: 'ストリーム', score: 98, weight: 0.10 }
    ]
  });
  const legendText = legend.children.map(row => row.children.map(child => child.textContent || '').join('')).join(' ');
  assert.ok(legendText.includes('今回の結果'));
  assert.ok(legendText.includes('Same-condition Editor'));
  assert.ok(strokes.includes('#e2a34a'));
});


test('degradation cards connect V7 measurements to scenes, regions and exact frame timestamps', () => {
  const helper = sliceBetween('function v8CollectItemEvidence(item){', 'function v8BuildBenchmarkConditions(runReport){');
  const render = sliceBetween('function v8RenderDegradation(report){', 'function v8BuildBenchmarkConditions(runReport){');
  const created = [];
  const element = () => ({
    children: [], className: '', textContent: '',
    append(...items) { this.children.push(...items); },
    appendChild(item) { this.children.push(item); },
    set textContent(value) { this._text = String(value); if (this._text === '') this.children = []; },
    get textContent() { return [this._text || '', ...this.children.map(x => x.textContent || '')].join(' '); }
  });
  const root = element();
  const sandbox = {
    $: id => id === 'v8DegradationCards' ? root : null,
    document: { createElement: () => { const node = element(); created.push(node); return node; } },
    v7State: {
      lastReport: {
        scenes: [{ name: 'Scene 4', frames: 25, metrics: { blur: { score: 91.2, severity: 0.12 } } }],
        regions: [{ detector: 'ぼけ・細部損失', sceneName: 'Scene 4', region: '2列-3行', coords: 'x:480–960, y:540–810', severity: 0.13, score: 90.8, samples: 12000 }],
        frames: [{ frame: 11, pts: 2.125, sceneName: 'Scene 4', metrics: { blur: { score: 89.5, severity: 0.15 } } }]
      }
    },
    v9State: { lastReport: null },
    V7_DETECTORS: [{ key: 'blur', label: 'ぼけ・細部損失' }],
    V8_DEGRADATION_GUIDANCE: { blur: { effect: '細部が弱くなる可能性', meaning: '輝度エッジの損失' } },
    v8ScoreBand: () => ({ tier: 'medium', label: '要確認' })
  };
  vm.createContext(sandbox);
  vm.runInContext(helper + render, sandbox, { filename: 'index.html#degradation-evidence' });
  sandbox.v8RenderDegradation({ items: [{ key: 'blur', label: 'ぼけ', score: 91.2, detail: 'severity=0.12', status: '測定済み' }] });
  assert.match(root.textContent, /Scene 4/);
  assert.match(root.textContent, /2列-3行/);
  assert.match(root.textContent, /Frame 12/);
  assert.match(root.textContent, /PTS 2\.125s/);
});

test('algorithm candidate cards show measured counter-indicators and missing metadata', () => {
  const helper = sliceBetween('function v8CollectItemEvidence(item){', 'function v8RenderDegradation(report){');
  const render = sliceBetween('function v8RenderAlgorithmInference(report){', 'const V8_SUPPORTED_REPORT_SCHEMAS');
  const roots = {
    v8AlgorithmCandidates: { children: [], textContent: '', appendChild(item) { this.children.push(item); } },
    v8ToolFingerprintMatches: { children: [], textContent: '', appendChild(item) { this.children.push(item); } }
  };
  const makeElement = () => ({
    children: [], textContent: '', className: '',
    append(...items) { this.children.push(...items); },
    appendChild(item) { this.children.push(item); },
    set textContent(value) { this._text = String(value); if (this._text === '') this.children = []; },
    get textContent() { return [this._text || '', ...this.children.map(x => x.textContent || '')].join(' '); }
  });
  const sandbox = {
    $: id => roots[id] || null,
    document: { createElement: makeElement },
    v7State: { lastReport: { scenes: [], regions: [], frames: [] } },
    v9State: { lastReport: null },
    v8FindToolFingerprintMatches: () => [],
    V7_DETECTORS: [],
    v8State: { benchmarks: [] }
  };
  vm.createContext(sandbox);
  vm.runInContext(helper + render, sandbox, { filename: 'index.html#algorithm-review' });
  sandbox.v8RenderAlgorithmInference({
    software: 'Test Editor',
    profile: 'Test profile',
    comparisonContext: { streams: { reference: { pixelFormat: 'yuv420p' }, output: { pixelFormat: 'yuv420p' } } },
    items: [
      { key: 'pixelFidelity', score: 99.9 },
      { key: 'ringing', score: 100 },
      { key: 'blur', score: 92 },
      { key: 'texture', score: 93 }
    ],
    algorithmInference: {
      candidates: [{
        id: 'spatial-smoothing', label: '空間平滑化', description: 'エッジ・高周波成分が弱い',
        evidence: [{ key: 'blur', label: 'ぼけ', score: 92 }, { key: 'texture', label: 'テクスチャ', score: 93 }],
        confidence: '中'
      }]
    }
  });
  const text = roots.v8AlgorithmCandidates.children.map(x => x.textContent).join(' ');
  assert.match(text, /反証・慎重な材料/);
  assert.match(text, /全体の信号忠実度は高く/);
  assert.match(text, /追加確認・不足情報/);
  assert.match(text, /出力codec未取得/);
  assert.match(text, /出力bitrate未取得/);
});

test('standard standalone and previous browser exports can be registered with their original scores',()=>{
 for(const schema of ['VEBL-RunReport-Standalone-1.0','VEBL-RunReport-V71-1.0']){
  const report=makeReport({schema});
  const row=sandbox.v8ParseBenchmarkFile(report,'report.json')[0];
  assert.equal(row.overallScore,report.summary.overallScore);
  assert.equal(row.sourceSchema,schema);
 }
 assert.doesNotMatch(html,/\.schema='VEBL-RunReport-V(68|71)-1.0'/);
});
