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
  sliceBetween('function v8DrawRelativeChart(', 'function v8ReportItem'),
  sliceBetween('function v8BuildBenchmarkConditions(runReport){', 'function v8LoadBenchmarkStore()'),
  sliceBetween('function v8NormalizeToolName(name){', 'function v8RenderBenchmarkComparison(report)')
].join('\n');

const elements = Object.create(null);
function makeElement() {
  const classes = new Set();
  return {
    textContent: '',
    _innerHTML: '',
    get innerHTML() { return this._innerHTML; },
    set innerHTML(value) { this._innerHTML = String(value); this.textContent = this._innerHTML.replace(/<[^>]*>/g, ''); },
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
    setAttribute() {},
    clientWidth: 1100,
    parentElement: { clientWidth: 1100 },
    drawnText: [],
    getContext() {
      const target = this;
      return {
        clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
        roundRect() {}, rect() {}, fill() {},
        fillText(value) { target.drawnText.push(String(value)); }
      };
    }
  };
}

[
  'v8RelativeBenchmark', 'v8RelativeSource', 'v8RelativeChartWrap',
  'v8RelativeEmptyState', 'v8RelativeBenchmarkChart', 'v8RelativeChartLegend', 'v8RelativeChartNote'
].forEach(id => { elements[id] = makeElement(); });

const sandbox = {
  v8State: { benchmarks: [] },
  document: { body: { classList: { contains: () => false } } },
  $: id => elements[id] || null
};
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

test('current result is included with Canva and Weilo and all bars are sorted by descending score', () => {
  sandbox.v8State.benchmarks = [];
  elements.v8RelativeBenchmarkChart.drawnText = [];
  const report = makeReport({ summary: { overallScore: 99.25 } });
  sandbox.v8RenderRelativeBenchmark(report);
  assert.equal(elements.v8RelativeSource.textContent, '今回の結果＋参考データ');
  assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), false);
  assert.ok(elements.v8RelativeChartLegend.textContent.includes('今回の結果'));
  assert.ok(elements.v8RelativeChartLegend.textContent.includes('V68参考値'));
  const labels = elements.v8RelativeBenchmarkChart.drawnText.filter(text =>
    ['今回の結果', 'Canva（V68参考）', 'Weilo（V68参考）'].includes(text)
  );
  assert.deepEqual(labels, ['Weilo（V68参考）', '今回の結果', 'Canva（V68参考）']);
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
  assert.equal(elements.v8RelativeSource.textContent, '今回＋同条件＋参考データ');
  assert.equal(elements.v8RelativeEmptyState.classList.contains('hidden'), true);
  assert.equal(elements.v8RelativeBenchmarkChart.classList.contains('hidden'), false);
  assert.equal(elements.v8RelativeChartLegend.classList.contains('hidden'), false);
  const draw = sliceBetween('function v8DrawRelativeChart(', 'function v8RelativeBenchmarkRecords');
  assert.ok(draw.includes('const ticks=[0,25,50,75,100]'));
  assert.ok(draw.includes('row.overallScore.toFixed(2)'));
  assert.doesNotMatch(draw, /median|95|順位/);
  assert.ok(draw.includes('row.isReference?palette.referenceBar:palette.otherBar'));
});

test('Easy results show the existing relative comparison before the collapsed detailed report', () => {
  assert.match(html, /function placeQuickRelativeBenchmark\(mode\)/);
  assert.match(html, /placeQuickRelativeBenchmark\(mode\)/);
  assert.match(html, /quick\.insertBefore\(relative,importAction\|\|\$\('veblQuickHistory'\)\|\|null\)/);
  assert.match(html, /id="veblQuickCompareImport"/);
  assert.match(html, /id="veblQuickOpenBenchmarkImport"/);
  assert.match(html, /veblDetailedResults'\)\?\.setAttribute\('open',''\)/);
  assert.match(html, /v8BenchmarkFiles'\)\?\.click\(\)/);
  assert.match(html, /#veblQuickResult \.v8-relative-benchmark/);
});

test('manual analysis returns the shared relative comparison to its detailed-report location', () => {
  assert.match(html, /if\(mode\?\.mode==='manual'\)/);
  assert.match(html, /quickRelativeOriginalParent\.insertBefore\(relative/);
  assert.match(html, /if\(importAction\)importAction\.hidden=true/);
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

test('all presented-frame capture paths keep polling until verified or timed out', () => {
  const htmlAdapter = sliceBetween('const waitPresented=async(handle,targetTime', 'const capture=async(handle,time');
  const strictAdapter = sliceBetween('function v70CaptureOnce(', 'async function v70CaptureVerifiedWithRetry');
  const ptsAdapter = sliceBetween('function v84CaptureAtPtsOnce(', 'async function v84CaptureAtPtsWithRetry');
  assert.match(htmlAdapter, /requestNext\(\);/);
  assert.doesNotMatch(htmlAdapter, /callbackCount\s*<\s*(?:6|12)/);
  assert.doesNotMatch(strictAdapter, /callbackCount\s*<\s*12/);
  assert.doesNotMatch(ptsAdapter, /callbackCount\s*<\s*16/);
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
