'use strict';
// Offline logic integration test. FakeDecoder is a deterministic test double,
// not a substitute for a real browser/WebCodecs end-to-end test.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const match = html.match(/<script id="veblV81NativeYuvSupplement">([\s\S]*?)<\/script>/);
if (!match) throw new Error('V81 module not found in index.html');

class FakeVideoFrame {
  constructor(timestamp, luma) {
    this.timestamp = timestamp;
    this.format = 'I420';
    this.codedWidth = 2;
    this.codedHeight = 2;
    this.visibleRect = { width: 2, height: 2 };
    this.colorSpace = {
      primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false,
    };
    this.luma = luma;
  }
  allocationSize() { return 6; }
  async copyTo(buffer) {
    buffer.set([this.luma, this.luma, this.luma, this.luma, 128, 128]);
    return [
      { offset: 0, stride: 2 },
      { offset: 4, stride: 1 },
      { offset: 5, stride: 1 },
    ];
  }
  close() {}
}

class FakeEncodedVideoChunk {
  constructor(value) {
    Object.assign(this, value);
    this.data = new Uint8Array(value.data);
  }
}

class FakeVideoDecoder {
  constructor({ output, error }) {
    this.output = output;
    this.error = error;
    this.decodeQueueSize = 0;
  }
  static async isConfigSupported(config) {
    return { supported: true, config };
  }
  configure() {}
  decode(chunk) {
    this.output(new FakeVideoFrame(chunk.timestamp, chunk.data[0] + 10));
  }
  async flush() {}
  close() {}
  addEventListener() {}
  removeEventListener() {}
}

const ptsMs = [];
for (let scene = 1; scene <= 16; scene++) {
  // The Easy median of 16 samples is index 8 (the ninth sample).
  ptsMs.push(Math.round((scene * 2 + 8 * 0.03) * 1000));
}
function parseSyntheticMp4(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  return {
    bytes,
    samples: ptsMs.map((pts, i) => ({
      pts, duration: 30, index: i + 1, offset: i, size: 1, key: i === 0,
    })),
    timescale: 1000,
    codec: 'avc1.640028',
    entry: { width: 2, height: 2 },
    description: new Uint8Array([1, 2, 3]),
    sampleCount: 16,
    editList: null,
  };
}

const referenceFile = new Blob([new Uint8Array(16).fill(1)]);
const exportFile = new Blob([new Uint8Array(16).fill(2)]);
Object.defineProperty(referenceFile, 'name', { value: 'synthetic-reference.mp4' });
Object.defineProperty(exportFile, 'name', { value: 'synthetic-export.mp4' });

const window = {
  isSecureContext: true,
  crypto: webcrypto,
  VideoDecoder: FakeVideoDecoder,
  EncodedVideoChunk: FakeEncodedVideoChunk,
  __VEBL_V78_PARSE_AVC_MP4: parseSyntheticMp4,
  __veblAreMeasurementInputsCurrent: () => true,
  __veblGetMeasurementFiles: () => ({ reference: referenceFile, export: exportFile }),
};
window.window = window;

const context = {
  window,
  document: { getElementById: () => null },
  navigator: { userAgent: 'Chrome/144.0.0.0', platform: 'Linux' },
  crypto: webcrypto,
  VideoDecoder: FakeVideoDecoder,
  EncodedVideoChunk: FakeEncodedVideoChunk,
  Blob,
  Uint8Array,
  Uint32Array,
  ArrayBuffer,
  DataView,
  Map,
  Set,
  Math,
  Number,
  String,
  JSON,
  Date,
  TextEncoder,
  TextDecoder,
  Promise,
  Error,
  RangeError,
  console,
  setTimeout,
  clearTimeout,
};
vm.createContext(context);
vm.runInContext(match[1], context, { timeout: 5000 });

const frameResults = [];
for (let sceneId = 1; sceneId <= 16; sceneId++) {
  for (let i = 0; i < 16; i++) {
    const mediaTime = sceneId * 2 + i * 0.03;
    frameResults.push({
      sceneId,
      sample: frameResults.length + 1,
      referenceTime: mediaTime,
      captureAudit: {
        reference: { status: 'verified', expectedMediaTime: mediaTime, deltaMs: 0 },
        export: { status: 'verified', expectedMediaTime: mediaTime, deltaMs: 0 },
      },
    });
  }
}
const report = {
  createdAt: '2026-11-30T00:00:00.000Z',
  software: 'Synthetic integration fixture',
  profile: 'Synthetic I420 2x2',
  settings: {
    easyOverallStandard: true,
    samples: 256,
    workflowMode: 'easy',
    workflowScope: 'overall',
    sampleCaptureAudit: { toleranceMs: 5 },
  },
  frameResults,
  reference: { name: referenceFile.name, size: referenceFile.size },
  export: { name: exportFile.name, size: exportFile.size },
};

(async () => {
  const selfTest = window.__VEBL_V81_SELF_TEST();
  const result = await window.__VEBL_V81_CORE.run(report);
  const summary = {
    schema: 'VEBL-V81-Synthetic-Integration-Test-1.0',
    execution: 'NODE_FAKE_WEBCODECS_TEST_DOUBLE',
    realBrowserE2E: false,
    selfTest,
    integration: {
      status: result.status,
      classification: result.classification,
      selectedFrames: result.sampling?.framesCompared,
      referenceDecodeFrames: result.decode?.reference?.decoder?.decodedFrames,
      exportDecodeFrames: result.decode?.export?.decoder?.decodedFrames,
      referencePtsMatched: result.decode?.reference?.decoder?.ptsMatched,
      exportPtsMatched: result.decode?.export?.decoder?.ptsMatched,
      firstSelectedFrame: result.decode?.reference?.capture?.frames?.[0] ?? null,
      metrics: result.comparison?.components
        ? Object.fromEntries(Object.entries(result.comparison.components).map(([key, value]) => [key, {
            count: value.count, mae: value.mae, rmse: value.rmse,
            maxError: value.maxError, exactRatePercent: value.exactRatePercent,
          }]))
        : null,
      scoringImpact: result.scoringImpact,
      limitations: result.limitations,
    },
  };
  const integrationPassed = result.status === 'MEASURED'
    && result.comparison.components.Y.mae === 1
    && result.comparison.components.U.mae === 0
    && result.comparison.components.V.mae === 0
    && result.decode.reference.capture.frames.length === 16
    && result.decode.reference.decoder.ptsMatched
    && result.decode.export.decoder.ptsMatched;
  if (selfTest.passed !== selfTest.total || !integrationPassed) {
    console.error(JSON.stringify(summary, null, 2));
    process.exitCode = 1;
    return;
  }
  console.log(JSON.stringify(summary, null, 2));
})();
