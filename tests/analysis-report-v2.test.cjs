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
  sliceBetween('function v8Median(values){', 'function v8ReportItem'),
  sliceBetween('function v8BuildBenchmarkConditions(runReport){', 'function v8LoadBenchmarkStore()'),
  sliceBetween('function v8NormalizeToolName(name){', 'function v8RenderBenchmarkComparison(report)')
].join('\n');

const elements = Object.create(null);
function makeElement() {
  const classes = new Set();
  return {
    textContent: '',
    hidden: false,
    title: '',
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
    setAttribute() {}
  };
}

[
  'v8RelativeBenchmark', 'v8RelativeSource', 'v8RelativeStats',
  'v8RelativeChartWrap', 'v8RelativeActions', 'v8RelativeZoomPanel',
  'v8RelativeRank', 'v8RelativeRankNote', 'v8RelativeMedianDelta',
  'v8RelativeMedianNote', 'v8RelativeTopDelta', 'v8RelativeTopNote',
  'v8RelativeNotice', 'v8RelativeZoomToggle'
].forEach(id => { elements[id] = makeElement(); });

const sandbox = {
  v8State: { benchmarks: [] },
  $: id => elements[id] || null
};
vm.createContext(sandbox);
vm.runInContext(extracted, sandbox, { filename: 'index.html#benchmark-comparison' });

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

test('VEBL-Analysis-Report-2.0 is imported as a single report', () => {
  const records = sandbox.v8ParseBenchmarkFile(makeReport(), 'report-v2.json');
  assert.equal(records.length, 1);
  assert.equal(records[0].sourceSchema, 'VEBL-Analysis-Report-2.0');
  assert.equal(records[0].overallScore, 98.5);
  assert.equal(records[0].conditions.sampleCount, 16);
  assert.equal(records[0].environment.platform, 'test-platform');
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

test('comparison UI displays the explicit no-data state and hides ranking and charts', () => {
  sandbox.v8State.benchmarks = [];
  sandbox.v8RenderRelativeBenchmark(makeReport());
  assert.equal(elements.v8RelativeSource.textContent, '比較データなし');
  assert.equal(elements.v8RelativeStats.hidden, true);
  assert.equal(elements.v8RelativeChartWrap.hidden, true);
  assert.equal(elements.v8RelativeActions.hidden, true);
  assert.equal(elements.v8RelativeRankNote.textContent, '比較データなし');
  assert.match(elements.v8RelativeNotice.textContent, /比較データなし/);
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


test('report canvases are refreshed when the app theme changes', () => {
  assert.match(html, /v8InitEnhancedReportUI\.themeObserver=new MutationObserver/);
  assert.match(html, /attributeFilter:\['class'\]/);
  assert.match(html, /v8RenderRadar\(report\);v8RenderBenchmarkComparison\(report\);v8RenderRelativeBenchmark\(report\)/);
});
