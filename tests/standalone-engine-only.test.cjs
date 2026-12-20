'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function moduleSource(name) {
  const marker = '<script data-runtime-module="' + name + '">';
  const start = html.indexOf(marker);
  assert.ok(start >= 0, 'runtime module must exist: ' + name);
  const bodyStart = start + marker.length;
  const end = html.indexOf('</script>', bodyStart);
  assert.ok(end > bodyStart, 'runtime module must be closed: ' + name);
  return html.slice(bodyStart, end);
}

function createEngineApi({ standalone, gate = { allowed: false, bothLoadsReady: false }, settings = null, media = null } = {}) {
  const calls = [];
  const reference = { name: 'reference.mp4', size: 1234, type: 'video/mp4' };
  const output = { name: 'output.mp4', size: 5678, type: 'video/mp4' };
  const mediaSnapshot = media || {
    reference: { file: reference, loaded: true, width: 1920, height: 1080, duration: 110, readyState: 2 },
    export: { file: output, loaded: true, width: 1920, height: 1080, duration: 110, readyState: 2 }
  };
  const normalizedSettings = settings || {
    analysisMode: 'standard', sampleCount: 256, scaleLimit: 0,
    startTime: null, endTime: null, offsetMs: 0, customTests: { pixel: true }
  };
  const window = {
    VEBL: {
      ...(standalone ? { standaloneMeasurementUI: standalone } : {}),
      media: {
        snapshot: () => mediaSnapshot,
        files: () => ({ reference, export: output }),
        video: () => ({ requestVideoFrameCallback() {} }),
        onChange() { return () => {}; }
      }
    },
    __VEBL_MEASUREMENT_SETTINGS_MODEL_V1: {
      snapshot: () => normalizedSettings,
      validate: () => ({ ok: true, issues: [] }),
      subscribe() { return () => {}; }
    },
    addEventListener() {},
    dispatchEvent() {},
    __veblSetMeasurementReadiness(value) { calls.push(['readiness-model', value]); },
    __veblUpdateAnalyze() { calls.push('legacy-readiness-refresh'); },
    __veblGetMeasureGateState() { calls.push('legacy-readiness-check'); return gate; },
    __veblStartMeasurement() { calls.push('legacy-start'); return 'legacy-result'; },
    __veblCancelMeasurement() { calls.push('legacy-cancel'); return true; },
    __veblResetMeasurementInputs() { return true; }
  };
  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(moduleSource('runtime/01a_engine_api_contract.js'), context, {
    filename: 'index.html#runtime/01a_engine_api_contract.js'
  });
  return { window, calls };
}

test('new measurements always use the standalone runner even when its old toggle reports false', async () => {
  const calls = [];
  const standalone = {
    isEnabled: () => false,
    start: async () => { calls.push('standalone-start'); return 'standalone-result'; },
    isRunning: () => true,
    cancel: () => { calls.push('standalone-cancel'); return true; }
  };
  const { window, calls: hostCalls } = createEngineApi({ standalone });

  assert.equal(await window.VEBL.engine.actions.startMeasurement(), 'standalone-result');
  assert.equal(window.VEBL.engine.actions.cancelMeasurement(), true);
  assert.ok(calls.includes('standalone-start'));
  assert.ok(calls.includes('standalone-cancel'));
  assert.ok(!hostCalls.includes('legacy-start'));
  assert.ok(!hostCalls.includes('legacy-cancel'));
  assert.ok(hostCalls.some(x => Array.isArray(x) && x[0] === 'readiness-model'));
  assert.ok(!hostCalls.includes('legacy-readiness-refresh'));
  assert.ok(!hostCalls.includes('legacy-readiness-check'));
});

test('measurement fails closed instead of falling back to the legacy engine', () => {
  const { window, calls } = createEngineApi();
  assert.throws(
    () => window.VEBL.engine.actions.startMeasurement(),
    /新測定エンジンを読み込めませんでした/
  );
  assert.ok(!calls.includes('legacy-start'));
});

test('the standalone bridge reports the new engine as the only active route', () => {
  const window = {
    VEBL: {},
    addEventListener() {},
    dispatchEvent() {}
  };
  class CustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(moduleSource('runtime/67_standalone_measurement_ui_bridge.js'), context, {
    filename: 'index.html#runtime/67_standalone_measurement_ui_bridge.js'
  });
  assert.equal(window.VEBL.standaloneMeasurementUI.isEnabled(), true);
});

test('the existing engine selector remains checked and visually unchanged', () => {
  const controls = moduleSource('runtime/34_dual_upload_progress_result.js');
  assert.ok(controls.includes("checkbox.checked=true;"));
  assert.ok(controls.includes("checkbox.addEventListener('click',event=>{event.preventDefault();checkbox.checked=true;});"));
  assert.ok(controls.includes("option.style.cssText='display:flex;align-items:flex-start;gap:10px;padding:12px 14px;margin:12px 0;border:1px solid var(--line,#d7dee8);border-radius:12px;cursor:pointer;font-size:13px;';"));
  assert.ok(controls.includes("checkbox.style.cssText='margin-top:3px;accent-color:var(--accent,#0f6868);';"));
  assert.ok(controls.includes('<strong>新測定エンジンを使用（先行運用）</strong>'));
});

test('session history captures standalone run data and no longer reads legacy result/input state', () => {
  const history = moduleSource('runtime/33_session_history.js');
  const bridge = moduleSource('runtime/67_standalone_measurement_ui_bridge.js');

  assert.match(bridge, /getLastRun:\(\)=>\{if\(!last\)return null;/);
  assert.match(bridge, /current=root\.media\?\.files\?\.\(\)\|\|\{\}/);
  assert.match(bridge, /isCurrent:current\.reference===entry\.request\.files\.reference&&current\.export===entry\.request\.files\.export/);

  assert.match(history, /standaloneMeasurementUI\?\.getLastRun\?\.\(\)/);
  assert.match(history, /run\.result\?\.status!=='completed'/);
  assert.match(history, /run\.isCurrent!==true/);
  assert.match(history, /const mode=request\.workflow/);
  assert.match(history, /window\.VEBL\?\.media\?\.snapshot\?\.\(\)/);
  assert.doesNotMatch(history, /window\.VEBL\.engine\.(?:results\.last|inputs\.(?:snapshot|areCurrent))\(/);
});

test('standalone history record keeps the existing record core and data schema', () => {
  const history = moduleSource('runtime/33_session_history.js');
  assert.match(history, /HistoryCore\.makeRunKey\(createdAt,inputs\)/);
  assert.match(history, /HistoryCore\.createRunRecord\(/);
  assert.match(history, /HistoryCore\.fromLegacyRecords\(/);
  assert.match(history, /openLegacyRecords\(/);
  assert.match(history, /HistoryCore\.snapshotList\(records\)/);
});

test('preview and export APIs fail closed instead of invoking legacy result actions', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const standalone = {
    hasResult: () => false,
    getLastReport: () => null,
    getLastRun: () => null,
    exports: {
      sampleCsv: () => 'standalone-samples',
      scoreCsv: () => 'standalone-scores',
      reportJson: () => 'standalone-report',
      continuousTemporalCsv: () => 'standalone-temporal',
      resultBundle: () => 'standalone-bundle'
    }
  };
  const window = {
    VEBL: { standaloneMeasurementUI: standalone },
    addEventListener() {},
    dispatchEvent() {},
    __veblPreparePreviewRow() { legacyCalls.push('preview'); },
    __veblDownloadSampleCsv() { legacyCalls.push('sampleCsv'); },
    __veblDownloadScoreCsv() { legacyCalls.push('scoreCsv'); },
    __veblDownloadReportJson() { legacyCalls.push('reportJson'); },
    __veblDownloadContinuousCsv() { legacyCalls.push('continuousTemporalCsv'); },
    __veblDownloadResultBundle() { legacyCalls.push('resultBundle'); }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  assert.throws(() => window.VEBL.engine.preview.prepare(0), /新測定エンジンの結果がありません/);
  for (const name of ['sampleCsv', 'scoreCsv', 'reportJson', 'continuousTemporalCsv', 'resultBundle']) {
    assert.throws(() => window.VEBL.engine.exports[name](), /新測定エンジンの結果がありません/);
  }
  assert.deepEqual(legacyCalls, []);
});

test('result facade reads only the standalone runner result snapshot', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const window = {
    VEBL: {
      standaloneMeasurementUI: {
        hasResult: () => false,
        getLastReport: () => null,
        getLastRun: () => null
      }
    },
    addEventListener() {},
    dispatchEvent() {},
    __veblGetLastReport() { legacyCalls.push('last-report'); return { old: true }; },
    __veblGetLastRun() { legacyCalls.push('last-run'); return { old: true }; },
    __veblAreMeasurementInputsCurrent() { legacyCalls.push('inputs-current'); return true; }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  assert.equal(window.VEBL.engine.results.last(), null);
  assert.equal(window.VEBL.engine.results.lastRun(), null);
  assert.equal(window.VEBL.engine.results.isCurrent(), false);
  assert.deepEqual(legacyCalls, []);
});

test('input facade reads shared media resources instead of legacy engine snapshots', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const reference = { name: 'reference.mp4', size: 1234, type: 'video/mp4', lastModified: 10 };
  const output = { name: 'output.mp4', size: 5678, type: 'video/mp4', lastModified: 20 };
  const files = { reference, export: output };
  const window = {
    VEBL: {
      media: {
        snapshot: () => ({
          reference: { file: reference, width: 1920, height: 1080, duration: 110 },
          export: { file: output, width: 1280, height: 720, duration: 42 }
        }),
        files: () => files
      },
      standaloneMeasurementUI: { getLastRun: () => ({ isCurrent: true }) }
    },
    addEventListener() {},
    dispatchEvent() {},
    __veblGetInputSnapshot() { legacyCalls.push('snapshot'); return null; },
    __veblGetMeasurementFiles() { legacyCalls.push('files'); return null; },
    __veblAreMeasurementInputsCurrent() { legacyCalls.push('areCurrent'); return false; }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  const snapshot = window.VEBL.engine.inputs.snapshot();
  assert.equal(snapshot.source.name, 'reference.mp4');
  assert.equal(snapshot.source.width, 1920);
  assert.equal(snapshot.export.name, 'output.mp4');
  assert.equal(snapshot.export.duration, 42);
  assert.equal(window.VEBL.engine.inputs.files(), files);
  assert.equal(window.VEBL.engine.inputs.areCurrent(), true);
  assert.deepEqual(legacyCalls, []);
});

test('settings facade uses the normalized settings model with a UI-only binding', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const applied = [];
  let state = { sampleCount: 128, softwareName: 'New Editor' };
  const model = {
    snapshot: () => ({ ...state }),
    validate: () => ({ ok: true, issues: [] }),
    update: patch => { state = { ...state, ...patch }; return { ...state }; },
    reset: () => { state = { sampleCount: 256, softwareName: '自作ソフト' }; return { ...state }; }
  };
  const window = {
    VEBL: {},
    __VEBL_MEASUREMENT_SETTINGS_MODEL_V1: model,
    __VEBL_SETTINGS_UI_BINDING_V1: { apply: value => applied.push(value) },
    addEventListener() {},
    dispatchEvent() {},
    __veblGetMeasurementSettingsSnapshot() { legacyCalls.push('snapshot'); },
    __veblCaptureLegacyMeasurementSettings() { legacyCalls.push('capture'); },
    __veblValidateMeasurementSettings() { legacyCalls.push('validate'); },
    __veblUpdateMeasurementSettings() { legacyCalls.push('update'); },
    __veblResetMeasurementSettings() { legacyCalls.push('reset'); }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  assert.equal(window.VEBL.engine.settings.snapshot().sampleCount, 128);
  assert.equal(window.VEBL.engine.settings.validate().ok, true);
  assert.equal(window.VEBL.engine.settings.update({ sampleCount: 64 }).sampleCount, 64);
  assert.equal(window.VEBL.engine.settings.reset().sampleCount, 256);
  assert.equal(applied.length, 2);
  assert.deepEqual(legacyCalls, []);
});

test('workflow facade owns mode state and does not call legacy workspace mode globals', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const window = {
    VEBL: {},
    addEventListener() {},
    dispatchEvent() {},
    __veblGetModeSnapshot() { legacyCalls.push('get'); return { mode: 'manual', scope: 'custom' }; },
    __veblSetMeasurementMode() { legacyCalls.push('set'); }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  assert.deepEqual(
    { mode: window.VEBL.engine.workflow.getMode().mode, scope: window.VEBL.engine.workflow.getMode().scope },
    { mode: 'easy', scope: 'overall' }
  );
  const next = window.VEBL.engine.workflow.setMode('manual', 'custom');
  assert.equal(next.mode, 'manual');
  assert.equal(next.scope, 'custom');
  assert.equal(window.VEBL.engine.workflow.getMode().mode, 'manual');
  assert.deepEqual(legacyCalls, []);
});

test('legacy workspace mode controls subscribe to and update the standalone workflow model', () => {
  const workspace = moduleSource('runtime/09_legacy_workspace_compatibility.js');
  assert.match(workspace, /window\.VEBL\?\.measurementWorkflow\?\.snapshot\?\.\(\)/);
  assert.match(workspace, /window\.VEBL\?\.measurementWorkflow\?\.subscribe\?\.\(snapshot=>/);
  assert.match(workspace, /window\.VEBL\.measurementWorkflow\.setMode\(mode,scope\)/);
  assert.match(workspace, /setMode\(b\.dataset\.mode,measurementScope\)/);
  assert.match(workspace, /setMode\(measurementMode,b\.dataset\.scope\)/);
});

test('readiness model ignores the legacy gate and derives state from shared media/settings', () => {
  const { window, calls } = createEngineApi({ gate: { allowed: false, bothLoadsReady: false } });
  const gate = window.VEBL.engine.readiness.refresh();
  assert.equal(gate.allowed, true);
  assert.equal(gate.bothLoadsReady, true);
  assert.equal(gate.hasFiles, true);
  assert.ok(!calls.includes('legacy-readiness-check'));
  assert.ok(!calls.includes('legacy-readiness-refresh'));
});

test('readiness model blocks missing media before starting the standalone runner', () => {
  const media = {
    reference: { file: { name: 'reference.mp4', size: 100 }, loaded: true, width: 1920, height: 1080, duration: 110, readyState: 2 },
    export: { file: { name: 'output.mp4', size: 100 }, loaded: false, width: 1920, height: 1080, duration: 110, readyState: 1 }
  };
  const starts = [];
  const standalone = { isEnabled: () => true, start: () => { starts.push(true); }, isRunning: () => false, cancel: () => false };
  const { window } = createEngineApi({ standalone, media });
  const gate = window.VEBL.engine.readiness.get();
  assert.equal(gate.allowed, false);
  assert.equal(gate.bothLoadsReady, false);
  assert.throws(() => window.VEBL.engine.actions.startMeasurement(), /読み込み・デコード完了を待っています/);
  assert.deepEqual(starts, []);
});

test('media snapshots and source hashes use shared standalone adapters', async () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const legacyCalls = [];
  const file = { name: 'master.mp4', size: 1024 };
  const snapshot = { reference: { file, width: 1920, height: 1080, duration: 110 }, export: null };
  let changeListener = null;
  let hashes = 0;
  const window = {
    VEBL: {
      media: {
        snapshot: () => snapshot,
        files: () => ({ reference: file, export: null }),
        onChange: listener => { changeListener = listener; return () => { changeListener = null; }; }
      },
      fileFingerprint: {
        sha256: async selected => { assert.equal(selected, file); hashes++; return 'a'.repeat(64); }
      }
    },
    addEventListener() {},
    dispatchEvent() {},
    __veblGetMediaSnapshot() { legacyCalls.push('media'); return null; },
    __veblGetSourceSha256() { legacyCalls.push('hash'); return null; }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(api, context, { filename: 'index.html#runtime/01a_engine_api_contract.js' });

  assert.equal(window.VEBL.engine.media.snapshot(), snapshot);
  let changed = 0;
  window.VEBL.engine.media.onChange(() => { changed++; });
  changeListener();
  assert.equal(changed, 1);
  assert.equal(await window.VEBL.engine.inputs.sourceSha256(), 'a'.repeat(64));
  assert.equal(await window.VEBL.engine.inputs.sourceSha256(), 'a'.repeat(64));
  assert.equal(hashes, 1);
  assert.deepEqual(legacyCalls, []);
});

test('legacy measurement UI delegates readiness to the shared engine model', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  assert.match(legacy, /const engine=window\.VEBL\?\.engine/);
  assert.match(legacy, /const gate=engine\.readiness\.refresh\(\)/);
  assert.doesNotMatch(legacy, /window\.__veblGetMeasureGateState|window\.__veblUpdateAnalyze/);
  assert.doesNotMatch(legacy, /window\.__veblSetMeasurementReadiness\?\.\(gate\)/);
  assert.doesNotMatch(legacy, /v82LoadedMediaFile|getVideoLoadReadiness|isDecodedMediaReady/);
});

test('legacy workspace and diagnostic views read standalone result/input facades', () => {
  const workspace = moduleSource('runtime/09_legacy_workspace_compatibility.js');
  const integrity = moduleSource('runtime/18_reproducibility_audit.js');
  const spatial = moduleSource('runtime/42_spatial_quality_ui.js');
  const color = moduleSource('runtime/43_color_banding_ui.js');

  for (const source of [workspace, integrity, spatial, color]) {
    assert.doesNotMatch(source, /window\.__veblGetLastReport\?\.\(\)/);
  }
  assert.match(workspace, /engine\?\.results\?\.last\?\.\(\)/);
  assert.match(workspace, /engine\?\.inputs\?\.areCurrent\?\.\(\)/);
  assert.match(workspace, /engine\?\.inputs\?\.sourceSha256\?\.\(\)/);
  assert.match(integrity, /engine\?\.results\?\.last\?\.\(\)/);
  assert.match(spatial, /engine\?\.results\?\.last\?\.\(\)/);
  assert.match(color, /engine\?\.results\?\.last\?\.\(\)/);
});

test('master loader reads active readiness and input files from standalone engine facades', () => {
  const loader = moduleSource('runtime/11_universal_master_loader.js');
  assert.doesNotMatch(loader, /window\.__veblGetMeasureGateState\?\.\(\)/);
  assert.doesNotMatch(loader, /window\.__veblGetMeasurementFiles\?\.\(\)/);
  assert.match(loader, /window\.VEBL\?\.engine\?\.readiness\?\.get\?\.\(\)/);
  assert.match(loader, /window\.VEBL\?\.engine\?\.inputs\?\.files\?\.\(\)/);
});

test('standalone V65/V66 diagnostics receive each sample scene index explicitly', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const runner = moduleSource('runtime/01h_measurement_runner.js');
  const diagnostics = moduleSource('runtime/66_standalone_measurement_diagnostics.js');
  const spatial = moduleSource('runtime/14_spatial_quality_diagnostics.js');
  const color = moduleSource('runtime/15_color_banding_diagnostics.js');

  assert.doesNotMatch(legacy, /__veblV65CurrentSceneIndex/);
  assert.doesNotMatch(spatial, /__veblV65CurrentSceneIndex/);
  assert.doesNotMatch(color, /__veblV65CurrentSceneIndex/);
  assert.match(runner, /sceneIndex:sample\.sceneIndex/);
  assert.match(diagnostics, /const sceneIndex=Number\.isInteger\(sample\?\.sceneIndex\)\?sample\.sceneIndex:-1/);
  assert.match(diagnostics, /spatial\(referenceFrame,exportFrame,width,height,sceneIndex\)/);
  assert.match(diagnostics, /color\(referenceFrame,exportFrame,width,height,sceneIndex\)/);
  assert.match(diagnostics, /band\(referenceFrame,exportFrame,width,height,sceneIndex\)/);
  assert.match(spatial, /function computeSpatial\(ref,out,w,h,sceneIndex\)/);
  assert.match(color, /function computeColorV66\(ref,out,w,h,sceneIndex\)/);
  assert.match(color, /function computeBandingV66\(ref,out,w,h,sceneIndex\)/);
});

test('media input bridge routes load, reset and diagnostics through standalone controllers', () => {
  const bridge = moduleSource('runtime/01n_media_input_compatibility_bridge.js');
  const calls = [];
  const gate = { source: 'ready', export: 'loading', revision: 7 };
  let busy = false;
  const window = {
    VEBL: {
      standaloneMeasurementUI: { isRunning: () => busy },
      executionModel: {
        snapshot: () => ({ busy }),
        reset: message => { calls.push(['execution-reset', message]); }
      },
      engine: {
        status: () => ({ busy }),
        readiness: { refresh: () => { calls.push(['readiness-refresh']); } }
      },
      standaloneReferenceMediaInput: {
        loadReference: (...args) => { calls.push(['reference', ...args]); return 'standalone-reference-loaded'; },
        reset: () => { calls.push(['reference-reset']); return true; }
      },
      standaloneMediaInput: {
        loadExport: (...args) => { calls.push(['export', ...args]); return 'standalone-export-loaded'; },
        reset: () => { calls.push(['export-reset']); return true; }
      },
      mediaInputDiagnostics: {
        notify: (...args) => { calls.push(['notify', ...args]); return 'notified'; },
        record: (...args) => { calls.push(['record', ...args]); return 'recorded'; },
        get loadGate() { return gate; }
      }
    },
    __veblInvalidateMeasurementResult: message => { calls.push(['invalidate', message]); },
    __veblUpdateMeasureStatus: () => { calls.push(['update-status']); },
    dispatchEvent: event => { if (event.type === 'vebl:inputs-reset') calls.push(['event', event.type, event.detail]); }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, CustomEvent };
  vm.createContext(context);
  vm.runInContext(bridge, context, { filename: 'index.html#runtime/01n_media_input_compatibility_bridge.js' });

  const api = window.VEBL.mediaInputBridge;
  const file = { name: 'sample.mp4' };
  const options = { userGestureLoad: true };
  assert.equal(api.loadReference(file, options), 'standalone-reference-loaded');
  assert.equal(api.loadExport(file, options), 'standalone-export-loaded');
  assert.equal(api.reset(), true);
  assert.equal(api.notify('export', { phase: 'ready' }), 'notified');
  assert.equal(api.record({ role: 'export', event: 'complete' }), 'recorded');
  assert.deepEqual({ ...api.loadGate }, gate);
  const referenceCall = calls.find(row => row[0] === 'reference');
  const exportCall = calls.find(row => row[0] === 'export');
  assert.ok(referenceCall, 'reference load must route to the standalone reference controller');
  assert.equal(referenceCall[1], file);
  assert.equal(referenceCall[2], options);
  assert.ok(exportCall, 'export load must route to the standalone export controller');
  assert.equal(exportCall[1], file);
  assert.equal(exportCall[2], options);
  assert.ok(calls.some(row => row[0] === 'invalidate'));
  assert.ok(calls.some(row => row[0] === 'execution-reset'));
  assert.ok(calls.some(row => row[0] === 'event' && row[1] === 'vebl:inputs-reset'));
  assert.ok(calls.some(row => row[0] === 'readiness-refresh'));
  assert.ok(calls.some(row => row[0] === 'update-status'));
  assert.equal(calls.find(row => row[0] === 'notify')[0], 'notify');
  assert.equal(calls.find(row => row[0] === 'record')[0], 'record');

  busy = true;
  const before = calls.length;
  assert.equal(api.reset(), false);
  assert.equal(calls.length, before, 'busy reset must not clear results or inputs');
});


test('engine, master loader and media UI route through standalone media controllers', () => {
  const api = moduleSource('runtime/01a_engine_api_contract.js');
  const master = moduleSource('runtime/11_universal_master_loader.js');
  const mediaUi = moduleSource('runtime/39_media_input_ui.js');
  const bridge = moduleSource('runtime/01n_media_input_compatibility_bridge.js');
  const referenceInput = moduleSource('runtime/01p_standalone_reference_media_input.js');
  assert.match(api, /root\.mediaInputBridge\.loadReference/);
  assert.match(api, /root\.mediaInputBridge\.loadExport/);
  assert.match(api, /root\.mediaInputBridge\.reset/);
  assert.doesNotMatch(api, /__veblLoadReferenceFile|__veblLoadExportFile|__veblResetMeasurementInputs|window\\.__veblVideoLoadGate/);
  assert.match(api, /root\.mediaInputBridge\?\.loadGate/);
  assert.doesNotMatch(master, /__veblNotifyVideoLoad|__veblRecordVideoLoadEvent|window\.__veblVideoLoadGate/);
  assert.doesNotMatch(mediaUi, /__veblRecordVideoLoadEvent/);
  assert.doesNotMatch(bridge, /__veblLoadReferenceFile|__veblLoadExportFile|__veblNotifyVideoLoad|__veblRecordVideoLoadEvent|__veblVideoLoadGate/);
  assert.match(bridge, /root\.standaloneReferenceMediaInput/);
  assert.match(bridge, /root\.standaloneMediaInput/);
  assert.match(referenceInput, /adapter\.openInPlace\(video,file/);
  assert.match(referenceInput, /'object-url','srcObject-blob'/);
  assert.match(referenceInput, /'verified-http-url'/);
  assert.doesNotMatch(referenceInput, /\.play\(/);
  assert.match(moduleSource('runtime/01o_standalone_export_media_input.js'), /adapter\.openInPlace\(video,mediaFile/);
});

test('legacy V64/V82 temporal analyzer is removed while standalone temporal analysis remains wired', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const mediaAdapter = moduleSource('runtime/01i_html_video_media_adapter.js');
  const temporalCore = moduleSource('runtime/01m_continuous_temporal_core.js');
  const runner = moduleSource('runtime/01h_measurement_runner.js');
  const uiBridge = moduleSource('runtime/67_standalone_measurement_ui_bridge.js');

  for (const obsolete of [
    'v64AnalyzeContinuousMotion',
    'v64AnalyzeContinuousMotionRealtime',
    'v64AnalyzeOneMotionScene',
    'v64CaptureLuma',
    'v64DownloadContinuousCsv',
    'v82AnalyzeContinuousMotionFromPts',
    'v82DecodeTemporalVideo',
    'v82BuildPtsScene',
    '__VEBL_V82_TEMPORAL_CORE',
    '__VEBL_V82_TEMPORAL_DIAGNOSTICS',
    'V64_MOTION_SCENE_INDICES'
  ]) assert.equal(legacy.includes(obsolete), false, 'obsolete legacy temporal API remains: ' + obsolete);

  assert.match(mediaAdapter, /root\.continuousTemporalCore/);
  assert.match(mediaAdapter, /analyzeContinuousTemporal/);
  assert.match(temporalCore, /computeTemporalPairMetrics/);
  assert.match(runner, /media\.analyzeContinuousTemporal/);
  assert.match(uiBridge, /continuousTemporalCsv/);
});

test('orphaned legacy helpers are removed while standalone services remain available', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const samplePlan = moduleSource('runtime/01g_sample_plan_core.js');

  for (const obsolete of [
    'function addDownload(',
    'function buildUniformSamplePlan(',
    'function le16(',
    'function setMeta(',
    'function resetVideoMeta(',
    'function v18WorkerRuntime(',
    'function v8EnvironmentFingerprint(',
    'function v9MeanAbs(',
    'function v9Median(',
    'previousCancel'
  ]) assert.equal(legacy.includes(obsolete), false, 'orphaned legacy helper remains: ' + obsolete);

  assert.match(legacy, /function v18EnsureWorker\(\)/);
  assert.match(legacy, /v19WorkerRuntime\.toString\(\)/);
  assert.match(legacy, /async function zipStore\(/);
  assert.match(samplePlan, /function buildUniformSamplePlan\(/);
  assert.match(samplePlan, /createPlan\(request, metadata, options=\{\}\)/);
});

test('legacy sync and PTS helpers are removed in favor of the standalone visual anchor module', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const sync = moduleSource('runtime/01k_visual_anchor_sync.js');
  const bootstrap = moduleSource('runtime/01l_measurement_browser_bootstrap.js');
  const runner = moduleSource('runtime/01h_measurement_runner.js');
  const ptsAudit = moduleSource('runtime/20_pts_frame_audit.js');

  for (const obsolete of [
    'v84BuildAvcPtsIndex',
    'v84CaptureAtPtsWithRetry',
    'estimateTimelineSync',
    'V62_SYNC_ANCHORS',
    'v62CaptureFingerprint',
    'v85CalibrateManualSync',
    '__VEBL_V85_SYNC_TEST_API'
  ]) assert.equal(legacy.includes(obsolete), false, 'obsolete legacy API remains: ' + obsolete);

  assert.match(sync, /resolveEasy/);
  assert.match(sync, /resolveManual/);
  assert.match(sync, /analyzeManualSyncAnchorMatches/);
  assert.match(sync, /drift_detected/);
  assert.match(bootstrap, /root\.visualAnchorSync\.create/);
  assert.match(runner, /dependencies\.synchronizer/);
  assert.ok(ptsAudit.length > 0, 'the current standalone PTS audit module remains available');
});

test('legacy status updates preserve the shared standalone execution busy and cancel state', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const setAnalysis = legacy.match(/function setAnalysis\(s,p\)\{[\s\S]*?\}/)?.[0] || '';
  assert.match(setAnalysis, /const current=model\.snapshot\(\)/);
  assert.match(setAnalysis, /busy:!!current\.busy,cancelRequested:!!current\.cancelRequested/);
  assert.doesNotMatch(setAnalysis, /state\.busy|state\.cancel/);
});

test('legacy measurement execution implementation is removed and only standalone start remains', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const engineApi = moduleSource('runtime/01a_engine_api_contract.js');
  const runner = moduleSource('runtime/01h_measurement_runner.js');
  const bootstrap = moduleSource('runtime/01l_measurement_browser_bootstrap.js');
  const uiBridge = moduleSource('runtime/67_standalone_measurement_ui_bridge.js');

  assert.doesNotMatch(legacy, /async function\s+runMeasurement\s*\(/);
  assert.doesNotMatch(legacy, /__veblStartMeasurement|__veblCancelMeasurement/);
  assert.match(engineApi, /const standalone=window\.VEBL\?\.standaloneMeasurementUI/);
  assert.match(engineApi, /return standalone\.start\(\)/);
  assert.doesNotMatch(engineApi, /__veblStartMeasurement|__veblCancelMeasurement/);
  assert.match(runner, /contract:'vebl\.measurement'/);
  assert.match(bootstrap, /root\.measurement\.configure/);
  assert.match(uiBridge, /root\.measurementBrowser\.configure/);
  assert.match(uiBridge, /Object\.defineProperty\(root,'standaloneMeasurementUI'/);
});

test('retired legacy video loader and readiness compatibility globals are removed', () => {
  const legacy = moduleSource('runtime/01_legacy_measurement_engine.js');
  const reference = moduleSource('runtime/01p_standalone_reference_media_input.js');
  const exported = moduleSource('runtime/01o_standalone_export_media_input.js');
  const adapter = moduleSource('runtime/01i_html_video_media_adapter.js');

  assert.doesNotMatch(legacy, /function\s+loadVideo\s*\(/);
  assert.doesNotMatch(legacy, /__veblLoadReferenceFile|__veblLoadExportFile|v68PendingVideoLoad|v68VideoLoadGeneration/);
  assert.match(legacy, /const gate=engine\.readiness\.refresh\(\)/);
  assert.doesNotMatch(legacy, /__veblGetMeasureGateState|__veblUpdateAnalyze/);
  assert.doesNotMatch(legacy, /v82LoadedMediaFile|getVideoLoadReadiness|isDecodedMediaReady|__veblSetLegacyMediaLoadedFile/);
  assert.doesNotMatch(reference, /__veblSetLegacyMediaLoadedFile|window\.__veblVideoLoadGate|window\.__veblNotifyVideoLoad|window\.__veblRecordVideoLoadEvent/);
  assert.doesNotMatch(exported, /__veblSetLegacyMediaLoadedFile|window\.__veblNotifyVideoLoad/);
  assert.match(adapter, /vebl\.html-video-media-adapter@1\.2\.0/);
  assert.match(reference, /vebl\.standalone-reference-media-input/);
});

test('export video input is loaded through the standalone media adapter and shared media state', async () => {
  const source = moduleSource('runtime/01o_standalone_export_media_input.js');
  const video = { id: 'exportVideo' };
  const fileState = { value: null };
  const urlState = { value: null };
  const metadataState = { value: null };
  const events = [];
  const opened = [];
  const closed = [];
  let clearCount = 0;
  const media = {
    video: role => { assert.equal(role, 'export'); return video; },
    file: role => { assert.equal(role, 'export'); return fileState.value; },
    url: role => { assert.equal(role, 'export'); return urlState.value; },
    setFile: (role, file) => { fileState.value = file; },
    setUrl: (role, url) => { urlState.value = url; },
    publishMetadata: (role, file, selectedVideo) => { metadataState.value = { role, file, video: selectedVideo }; },
    clear: role => { assert.equal(role, 'export'); clearCount++; fileState.value = null; urlState.value = null; metadataState.value = null; }
  };
  const adapter = {
    async openInPlace(selectedVideo, file, options) {
      opened.push({ selectedVideo, file, role: options.role, signal: options.signal });
      options.onProgress(20);
      options.onProgress(70);
      return { url: 'blob:standalone-export-' + opened.length, metadata: { width: 1280, height: 720, duration: 17, decoder: 'HTMLVideoElement' } };
    },
    async close(handle) { closed.push(handle); }
  };
  const window = {
    VEBL: {
      media,
      htmlVideoMediaAdapter: { create: () => adapter },
      mediaInputBridge: { record: entry => events.push({ type: 'record', ...entry }) }
    },
    dispatchEvent: event => events.push({ type: event.type, detail: event.detail }),
    addEventListener() {}
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = { window, document: {}, URL: {}, CustomEvent, AbortController };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'index.html#runtime/01o_standalone_export_media_input.js' });

  const api = window.VEBL.standaloneMediaInput;
  const file = { name: 'output.mp4', size: 2345, arrayBuffer: async () => new ArrayBuffer(0) };
  const result = await api.loadExport(file);

  assert.equal(opened.length, 1);
  assert.equal(opened[0].selectedVideo, video);
  assert.equal(opened[0].file, file);
  assert.equal(opened[0].role, 'export');
  assert.equal(fileState.value, file);
  assert.equal(urlState.value, 'blob:standalone-export-1');
  assert.equal(metadataState.value.video, video);
  assert.equal(result.width, 1280);
  assert.equal(result.height, 720);
  assert.ok(events.some(x => x.type === 'vebl:video-load-progress' && x.detail.phase === 'ready'));
  assert.equal(api.isLoading(), false);

  const nextFile = { name: 'next.mp4', size: 4567, arrayBuffer: async () => new ArrayBuffer(0) };
  await api.loadExport(nextFile);
  assert.equal(opened.length, 2);
  assert.equal(closed.length, 1);
  assert.equal(fileState.value, nextFile);

  assert.equal(api.reset(), true);
  await Promise.resolve();
  assert.equal(closed.length, 2);
  assert.equal(fileState.value, null);
  assert.equal(urlState.value, null);
  assert.ok(clearCount >= 3);
});

test('export input controller cancels a superseded load and prevents stale completion', async () => {
  const source = moduleSource('runtime/01o_standalone_export_media_input.js');
  const video = { id: 'exportVideo' }, opened = [];
  let file = null;
  const media = {
    video: () => video, file: () => file, url: () => null,
    setFile: (_role, value) => { file = value; }, setUrl() {},
    publishMetadata() {},
    clear() { file = null; }
  };
  const adapter = {
    openInPlace(selectedVideo, selectedFile, options) {
      opened.push(selectedFile.name);
      if (selectedFile.name === 'slow.mp4') {
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            const error = new Error('superseded'); error.name = 'AbortError'; reject(error);
          }, { once: true });
        });
      }
      return Promise.resolve({ url: 'blob:fast', metadata: { width: 1920, height: 1080, duration: 3 } });
    },
    async close() {}
  };
  const window = { VEBL: { media, htmlVideoMediaAdapter: { create: () => adapter } }, dispatchEvent() {}, addEventListener() {} };
  class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } }
  const context = { window, document: {}, URL: {}, CustomEvent, AbortController };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'index.html#runtime/01o_standalone_export_media_input.js' });
  const api = window.VEBL.standaloneMediaInput;
  const slowFile = { name: 'slow.mp4', size: 12, arrayBuffer: async () => new ArrayBuffer(0) };
  const fastFile = { name: 'fast.mp4', size: 13, arrayBuffer: async () => new ArrayBuffer(0) };
  const slowPromise = api.loadExport(slowFile);
  await Promise.resolve();
  const fastPromise = api.loadExport(fastFile);
  await assert.rejects(slowPromise, error => error?.name === 'AbortError');
  const result = await fastPromise;
  assert.equal(result.fileName, 'fast.mp4');
  assert.deepEqual(opened, ['slow.mp4', 'fast.mp4']);
  assert.equal(file, fastFile);
});

test('export input reset event clears the selected File and closes its media handle', async () => {
  const source = moduleSource('runtime/01o_standalone_export_media_input.js');
  const video = { id: 'exportVideo', classList: { remove() {} }, style: { setProperty() {} } };
  let currentFile = null, currentUrl = null, closeCount = 0;
  const listeners = new Map(), events = [];
  const media = {
    video: () => video,
    file: () => currentFile,
    setFile: (_role, file) => { currentFile = file; },
    setUrl: (_role, url) => { currentUrl = url; },
    publishMetadata() {},
    clear: () => { currentFile = null; currentUrl = null; }
  };
  const adapter = {
    async openInPlace(_video, file, options) {
      return {
        file, url: 'blob:' + file.name, sourceMode: options.sourceMode,
        metadata: { width: 1920, height: 1080, duration: 3 }, closed: false
      };
    },
    async close(handle) { if (!handle.closed) { handle.closed = true; closeCount++; } },
    getOpenHandleCount: () => closeCount ? 0 : 1
  };
  const window = {
    VEBL: { media, htmlVideoMediaAdapter: { create: () => adapter } },
    navigator: { userAgent: 'Desktop Chrome', platform: 'TestPlatform', maxTouchPoints: 0 },
    dispatchEvent(event) {
      events.push(event);
      for (const fn of [...(listeners.get(event.type) || [])]) fn(event);
    },
    addEventListener(type, fn) {
      const rows = listeners.get(type) || [];
      rows.push(fn); listeners.set(type, rows);
    }
  };
  class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } }
  const context = { window, document: {}, URL: {}, CustomEvent, AbortController };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'index.html#runtime/01o_standalone_export_media_input.js' });

  const api = window.VEBL.standaloneMediaInput;
  const file = { name: 'export-reset.mp4', type: 'video/mp4', size: 42, arrayBuffer: async () => new ArrayBuffer(0) };
  await api.loadExport(file);
  assert.equal(currentFile, file);
  assert.equal(closeCount, 0);

  window.dispatchEvent({ type: 'vebl:inputs-reset', detail: { reason: 'test reset' } });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(currentFile, null);
  assert.equal(currentUrl, null);
  assert.equal(closeCount, 1);
  assert.ok(events.some(event => event.type === 'vebl:video-load-progress' && event.detail?.phase === 'idle'));
});

test('HTML video adapter loads and releases a file in the existing video element without changing its UI state', async () => {
  const source = moduleSource('runtime/01i_html_video_media_adapter.js');
  const revoked = [];
  const listeners = new Map();
  const video = {
    isConnected: true,
    readyState: 0, networkState: 1,
    videoWidth: 0, videoHeight: 0, duration: NaN,
    currentTime: 0, paused: true, preload: 'none',
    srcObject: null, seekable: { length: 0 },
    style: { position: 'relative', display: 'block', opacity: '1' },
    parentNode: { id: 'visible-preview-container' },
    addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(fn); },
    removeEventListener(name, fn) { listeners.get(name)?.delete(fn); },
    dispatch(name) { for (const fn of [...(listeners.get(name) || [])]) fn({ type: name }); },
    pause() { this.paused = true; },
    removeAttribute(name) { if (name === 'src') { this._src = ''; this.readyState = 0; this.videoWidth = 0; this.videoHeight = 0; this.duration = NaN; } },
    load() {
      if (!this._src) { this.readyState = 0; return; }
      this.readyState = 1; this.videoWidth = 1280; this.videoHeight = 720; this.duration = 12;
      this.dispatch('loadedmetadata');
      this.readyState = 2;
      this.dispatch('loadeddata');
    },
    set src(value) { this._src = value; },
    get src() { return this._src || ''; }
  };
  const URL = {
    createObjectURL(file) { return 'blob:' + file.name; },
    revokeObjectURL(value) { revoked.push(value); }
  };
  const window = { VEBL: {}, dispatchEvent() {}, addEventListener() {} };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const document = {
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          width: 0, height: 0,
          getContext() {
            return {
              fillStyle: '',
              fillRect() {},
              drawImage() {},
              getImageData() { return { data: new Uint8ClampedArray(4) }; }
            };
          }
        };
      }
      throw new Error('Unexpected document element: ' + tag);
    }
  };
  const context = { window, document, URL, CustomEvent, AbortController, setTimeout, clearTimeout };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'index.html#runtime/01i_html_video_media_adapter.js' });

  const adapter = window.VEBL.htmlVideoMediaAdapter.create({ document, URL, timeoutMs: 1000 });
  const originalParent = video.parentNode;
  const originalStyle = { ...video.style };
  const firstFile = { name: 'first.mp4', size: 10, arrayBuffer: async () => new ArrayBuffer(0) };
  const first = await adapter.openInPlace(video, firstFile, { role: 'export' });

  assert.equal(first.ownedVideo, false);
  assert.equal(first.managedSource, true);
  assert.equal(first.metadata.width, 1280);
  assert.equal(video.src, 'blob:first.mp4');
  assert.equal(video.parentNode, originalParent);
  assert.deepEqual({ ...video.style }, originalStyle);
  assert.equal(adapter.getOpenHandleCount(), 1);

  const secondFile = { name: 'second.mp4', size: 20, arrayBuffer: async () => new ArrayBuffer(0) };
  const second = await adapter.openInPlace(video, secondFile, { role: 'export' });
  assert.equal(first.closed, true);
  assert.ok(revoked.includes('blob:first.mp4'));
  assert.equal(video.src, 'blob:second.mp4');
  assert.equal(adapter.getOpenHandleCount(), 1);

  await adapter.close(second);
  assert.equal(video.src, '');
  assert.ok(revoked.includes('blob:second.mp4'));
  assert.equal(adapter.getOpenHandleCount(), 0);
});
