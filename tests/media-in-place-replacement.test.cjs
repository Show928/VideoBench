'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const marker = '<script data-runtime-module="runtime/01i_html_video_media_adapter.js">';
const moduleStart = html.indexOf(marker);
const moduleEnd = html.indexOf('</script>', moduleStart + marker.length);
assert.ok(moduleStart >= 0 && moduleEnd > moduleStart, 'HTML video media adapter module must exist');
const moduleSource = html.slice(moduleStart + marker.length, moduleEnd);

class FakeVideo {
  constructor() {
    this.isConnected = true;
    this.readyState = 0;
    this.networkState = 0;
    this.videoWidth = 0;
    this.videoHeight = 0;
    this.duration = NaN;
    this.paused = true;
    this.preload = 'none';
    this.src = '';
    this.srcObject = null;
    this.currentSrc = '';
    this.loadCalls = 0;
    this.listeners = new Map();
  }

  addEventListener(type, listener, options = {}) {
    const rows = this.listeners.get(type) || [];
    rows.push({ listener, once: options.once === true });
    this.listeners.set(type, rows);
  }

  removeEventListener(type, listener) {
    const rows = this.listeners.get(type) || [];
    this.listeners.set(type, rows.filter(row => row.listener !== listener));
  }

  dispatch(type) {
    const rows = [...(this.listeners.get(type) || [])];
    for (const row of rows) {
      if (row.once) this.removeEventListener(type, row.listener);
      row.listener({ type, target: this });
    }
  }

  removeAttribute(name) {
    if (name === 'src') this.src = '';
  }

  load() { this.loadCalls++; }
  pause() { this.paused = true; }
}

function createHarness() {
  const video = new FakeVideo();
  const createdUrls = [];
  const revokedUrls = [];
  let nextUrl = 0;
  const urlApi = {
    createObjectURL(file) {
      const value = 'blob:' + file.name + ':' + (++nextUrl);
      createdUrls.push({ value, file });
      return value;
    },
    revokeObjectURL(value) { revokedUrls.push(value); }
  };
  const document = {
    baseURI: 'https://bench.test/index.html',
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
      return new FakeVideo();
    }
  };
  const window = { VEBL: Object.create(null), location: { href: 'https://bench.test/index.html' } };
  vm.runInNewContext(moduleSource, {
    window,
    document,
    URL: globalThis.URL,
    AbortController,
    setTimeout,
    clearTimeout,
    console
  }, { filename: 'runtime/01i_html_video_media_adapter.js' });
  const adapter = window.VEBL.htmlVideoMediaAdapter.create({
    document,
    URL: urlApi,
    timeoutMs: 1000
  });
  return { adapter, video, createdUrls, revokedUrls };
}

function fakeFile(name) {
  return { name, size: 1, arrayBuffer: async () => new ArrayBuffer(1) };
}

async function yieldToMediaContinuation() {
  await new Promise(resolve => setImmediate(resolve));
}

test('superseding an in-place media load aborts the old request without clearing the new source', async () => {
  const { adapter, video, createdUrls, revokedUrls } = createHarness();
  const firstFile = fakeFile('first.mp4');
  const secondFile = fakeFile('second.mp4');

  const firstLoad = adapter.openInPlace(video, firstFile, { role: 'export' });
  const firstOutcome = firstLoad.then(
    value => ({ value }),
    error => ({ error })
  );
  assert.equal(video.src, createdUrls[0].value);

  const secondLoad = adapter.openInPlace(video, secondFile, { role: 'export' });
  assert.equal(video.src, createdUrls[1].value);
  const firstResult = await firstOutcome;
  assert.equal(firstResult.error?.name, 'AbortError');
  assert.deepEqual(revokedUrls, [createdUrls[0].value]);

  video.videoWidth = 1920;
  video.videoHeight = 1080;
  video.duration = 12;
  video.readyState = 1;
  video.dispatch('loadedmetadata');
  await yieldToMediaContinuation();
  video.readyState = 2;
  video.dispatch('loadeddata');

  const handle = await secondLoad;
  assert.equal(handle.file, secondFile);
  assert.equal(handle.metadata.width, 1920);
  assert.equal(video.src, createdUrls[1].value);
  assert.deepEqual(revokedUrls, [createdUrls[0].value]);
  assert.equal(adapter.getOpenHandleCount(), 1);

  await adapter.close(handle);
  assert.equal(video.src, '');
  assert.deepEqual(revokedUrls, [createdUrls[0].value, createdUrls[1].value]);
  assert.equal(adapter.getOpenHandleCount(), 0);
});

test('aborting an in-place media load releases its listeners, source and object URL', async () => {
  const { adapter, video, createdUrls, revokedUrls } = createHarness();
  const controller = new AbortController();
  const file = fakeFile('cancelled.mp4');
  const loading = adapter.openInPlace(video, file, {
    role: 'reference',
    signal: controller.signal
  });
  const outcome = loading.then(
    value => ({ value }),
    error => ({ error })
  );

  assert.equal(video.src, createdUrls[0].value);
  controller.abort('cancelled by test');
  const result = await outcome;

  assert.equal(result.error?.name, 'AbortError');
  assert.equal(video.src, '');
  assert.deepEqual(revokedUrls, [createdUrls[0].value]);
  assert.equal(adapter.getOpenHandleCount(), 0);
});


function createReferenceHarness({ userAgent = 'Desktop Chromium', openInPlace } = {}) {
  const video = {
    isConnected: true,
    readyState: 0,
    networkState: 0,
    videoWidth: 0,
    videoHeight: 0,
    duration: NaN,
    paused: true,
    muted: false,
    controls: false,
    autoplay: false,
    playsInline: false,
    preload: 'none',
    currentSrc: '',
    error: null,
    classList: { remove() {} },
    style: { setProperty() {} },
    listeners: new Map(),
    addEventListener(type, fn) {
      const rows = this.listeners.get(type) || [];
      rows.push(fn);
      this.listeners.set(type, rows);
    },
    removeEventListener(type, fn) {
      this.listeners.set(type, (this.listeners.get(type) || []).filter(row => row !== fn));
    },
    pause() { this.paused = true; },
    removeAttribute(name) { if (name === 'src') this.src = ''; },
    setAttribute() {},
    load() {},
    getAttribute(name) { return name === 'src' ? this.src || '' : null; }
  };
  const nodes = new Map();
  function makeNode(tag) {
    return {
      tagName: tag.toUpperCase(),
      dataset: {},
      style: { setProperty() {} },
      isConnected: true,
      children: [],
      addEventListener() {},
      appendChild(child) { this.children.push(child); return child; },
      insertAdjacentElement(_where, child) { this.children.push(child); return child; },
      querySelector() { return null; },
      getBoundingClientRect() { return { x: 0, y: 0, width: 320, height: 180 }; },
      setAttribute() {}
    };
  }
  const document = {
    baseURI: 'https://bench.test/index.html',
    getElementById(id) { return nodes.get(id) || null; },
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
      return makeNode(tag);
    }
  };
  const calls = [];
  const handles = new Set();
  let openNumber = 0;
  const adapter = {
    async openInPlace(target, file, options) {
      const index = ++openNumber;
      calls.push({ file, options, index });
      if (openInPlace) return openInPlace(target, file, options, index, handles);
      const handle = {
        file,
        url: options.sourceMode === 'object-url' ? 'blob:reference:' + index : null,
        sourceMode: options.sourceMode,
        video: target,
        metadata: { width: 1920, height: 1080, duration: 110, decoder: 'HTMLVideoElement' },
        closed: false
      };
      target.readyState = 2;
      target.networkState = 1;
      target.videoWidth = 1920;
      target.videoHeight = 1080;
      target.duration = 110;
      handles.add(handle);
      return handle;
    },
    async close(handle) {
      if (!handle || handle.closed) return;
      handle.closed = true;
      handles.delete(handle);
    },
    getOpenHandleCount() { return handles.size; }
  };
  const mediaState = {
    reference: { file: null, url: null, loaded: false },
    export: { file: null, url: null, loaded: false }
  };
  const media = {
    video(role) { return role === 'reference' ? video : null; },
    file(role) { return mediaState[role].file; },
    files() { return { reference: mediaState.reference.file, export: mediaState.export.file }; },
    setFile(role, file) { mediaState[role].file = file; mediaState[role].loaded = false; return this.snapshot(); },
    setUrl(role, url) { mediaState[role].url = url; return this.snapshot(); },
    publishMetadata(role, file, element) {
      mediaState[role] = { file, url: mediaState[role].url, loaded: true, width: element.videoWidth, height: element.videoHeight, duration: element.duration, readyState: element.readyState };
      return this.snapshot();
    },
    clear(role) {
      const target = mediaState[role];
      target.file = null; target.url = null; target.loaded = false;
      if (role === 'reference') {
        video.pause(); video.removeAttribute('src'); video.readyState = 0;
        video.videoWidth = 0; video.videoHeight = 0; video.duration = NaN;
      }
      return this.snapshot();
    },
    snapshot() {
      const view = role => {
        const state = mediaState[role];
        return {
          role, file: state.file ? { name: state.file.name, size: state.file.size, type: state.file.type || '' } : null,
          loaded: state.loaded, width: state.width || null, height: state.height || null,
          duration: state.duration ?? null, readyState: state.readyState || 0,
          networkState: state.networkState || 0, currentSrc: !!state.url
        };
      };
      return { reference: view('reference'), export: view('export') };
    }
  };
  const invalidations = [];
  const events = [];
  const windowListeners = new Map();
  const window = {
    VEBL: {
      media,
      htmlVideoMediaAdapter: { create: () => adapter },
      engine: { inputs: { snapshot: () => {
        const s = media.snapshot();
        return {
          source: s.reference.file ? { ...s.reference.file, width: s.reference.width, height: s.reference.height, duration: s.reference.duration } : null,
          export: s.export.file ? { ...s.export.file, width: s.export.width, height: s.export.height, duration: s.export.duration } : null
        };
      } } }
    },
    navigator: { userAgent, platform: 'TestPlatform', maxTouchPoints: 0 },
    location: { href: 'https://bench.test/index.html' },
    dispatchEvent(event) {
      events.push(event);
      for (const listener of [...(windowListeners.get(event.type) || [])]) listener(event);
    },
    addEventListener(type, listener) {
      const rows = windowListeners.get(type) || [];
      rows.push(listener);
      windowListeners.set(type, rows);
    },
    __veblInvalidateMeasurementResult(message) { invalidations.push(message); }
  };
  class CustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }
  const context = {
    window, document, URL, CustomEvent, AbortController, setTimeout, clearTimeout, console
  };
  vm.runInNewContext(moduleSourceFromHtml('runtime/01p_standalone_reference_media_input.js'), context, {
    filename: 'runtime/01p_standalone_reference_media_input.js'
  });
  return { window, video, media, adapter, calls, events, invalidations, nodes };
}

function moduleSourceFromHtml(moduleName) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const marker = '<script data-runtime-module="' + moduleName + '">';
  const start = html.indexOf(marker);
  const end = html.indexOf('</script>', start + marker.length);
  assert.ok(start >= 0 && end > start, 'module must be embedded in index.html: ' + moduleName);
  return html.slice(start + marker.length, end);
}

test('standalone reference input loads through the shared adapter and returns the engine snapshot', async () => {
  const harness = createReferenceHarness();
  const file = fakeFile('reference.mp4');
  const result = await harness.window.VEBL.standaloneReferenceMediaInput.loadReference(file);

  assert.deepEqual(harness.calls.map(call => call.options.sourceMode), ['object-url']);
  assert.equal(result.source.name, 'reference.mp4');
  assert.equal(result.source.width, 1920);
  assert.equal(harness.media.files().reference, file);
  assert.equal(harness.media.snapshot().reference.loaded, true);
  assert.equal(harness.invalidations.length, 1);
  assert.ok(harness.events.some(event => event.type === 'vebl:video-load-progress' && event.detail.phase === 'ready'));
});

test('reference input reset event clears the selected File and closes its media handle', async () => {
  const harness = createReferenceHarness();
  const file = fakeFile('reference-reset.mp4');
  await harness.window.VEBL.standaloneReferenceMediaInput.loadReference(file);

  assert.equal(harness.media.files().reference, file);
  assert.equal(harness.adapter.getOpenHandleCount(), 1);

  harness.window.dispatchEvent({ type: 'vebl:inputs-reset', detail: { reason: 'test reset' } });
  await yieldToMediaContinuation();

  assert.equal(harness.media.files().reference, null);
  assert.equal(harness.media.snapshot().reference.loaded, false);
  assert.equal(harness.adapter.getOpenHandleCount(), 0);
  assert.ok(harness.events.some(event => event.type === 'vebl:video-load-progress' && event.detail?.phase === 'idle'));
});

test('iOS reference input tries object URL, Blob srcObject, then only a hash-verified same-origin URL', async () => {
  const harness = createReferenceHarness({
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    openInPlace: async (video, file, options, index, handles) => {
      if (index < 3) {
        const error = new Error('source was not selected');
        error.code = 'RESOURCE_NOT_SELECTED';
        error.stage = 'source-selection';
        throw error;
      }
      const handle = {
        file, url: null, sourceMode: options.sourceMode, video,
        metadata: { width: 1920, height: 1080, duration: 110, decoder: 'HTMLVideoElement' },
        closed: false
      };
      video.readyState = 2; video.networkState = 1;
      video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110;
      handles.add(handle);
      return handle;
    }
  });
  const file = fakeFile('verified-master.mp4');
  const result = await harness.window.VEBL.standaloneReferenceMediaInput.loadReference(file, {
    verifiedSourceUrl: 'https://bench.test/VEBL_Universal_Test_Master.mp4'
  });

  assert.deepEqual(harness.calls.map(call => call.options.sourceMode), ['object-url', 'srcObject-blob', 'verified-http-url']);
  assert.equal(harness.calls[1].options.loadDelayMs, 300);
  assert.equal(harness.calls[2].options.verifiedSourceUrl, 'https://bench.test/VEBL_Universal_Test_Master.mp4');
  assert.equal(result.source.name, 'verified-master.mp4');
});

test('unverified or cross-origin URLs are never selected as a reference media fallback', async () => {
  const harness = createReferenceHarness({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
    openInPlace: async (video, file, options, index, handles) => {
      if (index === 1) {
        const error = new Error('source was not selected');
        error.code = 'RESOURCE_NOT_SELECTED';
        error.stage = 'source-selection';
        throw error;
      }
      const handle = {
        file, url: null, sourceMode: options.sourceMode, video,
        metadata: { width: 1920, height: 1080, duration: 110, decoder: 'HTMLVideoElement' },
        closed: false
      };
      video.readyState = 2; video.networkState = 1;
      video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110;
      handles.add(handle);
      return handle;
    }
  });
  await harness.window.VEBL.standaloneReferenceMediaInput.loadReference(fakeFile('manual.mp4'), {
    verifiedSourceUrl: 'https://cdn.example.invalid/master.mp4'
  });
  assert.deepEqual(harness.calls.map(call => call.options.sourceMode), ['object-url', 'srcObject-blob']);
  assert.ok(harness.calls.every(call => call.options.verifiedSourceUrl === null));
});

test('a newer reference selection cancels the previous load without deleting the new file', async () => {
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  const harness = createReferenceHarness({
    openInPlace: (video, file, options, index, handles) => new Promise((resolve, reject) => {
      if (index === 1) {
        startedResolve();
        options.signal.addEventListener('abort', () => {
          const error = new Error('superseded'); error.name = 'AbortError'; reject(error);
        }, { once: true });
        return;
      }
      const handle = {
        file, url: null, sourceMode: options.sourceMode, video,
        metadata: { width: 1920, height: 1080, duration: 110, decoder: 'HTMLVideoElement' },
        closed: false
      };
      video.readyState = 2; video.networkState = 1;
      video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110;
      handles.add(handle);
      resolve(handle);
    })
  });
  const api = harness.window.VEBL.standaloneReferenceMediaInput;
  const firstFile = fakeFile('old.mp4');
  const secondFile = fakeFile('new.mp4');
  const first = api.loadReference(firstFile);
  await started;
  const second = api.loadReference(secondFile);
  assert.equal(await first, null);
  const result = await second;
  assert.equal(result.source.name, 'new.mp4');
  assert.equal(harness.media.files().reference, secondFile);
  assert.equal(harness.media.snapshot().reference.loaded, true);
});


test('HTML video adapter opens a Blob srcObject source and cleans it without URL revocation', async () => {
  const { adapter, video, revokedUrls } = createHarness();
  const file = fakeFile('fallback.mp4');
  const pending = adapter.openInPlace(video, file, {
    role: 'reference',
    sourceMode: 'srcObject-blob'
  });
  assert.equal(video.srcObject, file);
  assert.equal(video.src, '');
  video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110; video.readyState = 1;
  video.dispatch('loadedmetadata');
  await yieldToMediaContinuation();
  video.readyState = 2;
  video.dispatch('loadeddata');
  const handle = await pending;

  assert.equal(handle.sourceMode, 'srcObject-blob');
  assert.equal(handle.url, null);
  assert.equal(handle.metadata.width, 1920);
  await adapter.close(handle);
  assert.equal(video.srcObject, null);
  assert.deepEqual(revokedUrls, []);
});

test('HTML video adapter accepts only same-origin verified HTTPS media URLs', async () => {
  const { adapter, video, revokedUrls } = createHarness();
  const file = fakeFile('master.mp4');
  const pending = adapter.openInPlace(video, file, {
    role: 'reference',
    sourceMode: 'verified-http-url',
    verifiedSourceUrl: 'https://bench.test/VEBL_Universal_Test_Master.mp4'
  });
  assert.equal(video.src, 'https://bench.test/VEBL_Universal_Test_Master.mp4');
  video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110; video.readyState = 1;
  video.dispatch('loadedmetadata');
  await yieldToMediaContinuation();
  video.readyState = 2;
  video.dispatch('loadeddata');
  const handle = await pending;
  assert.equal(handle.sourceMode, 'verified-http-url');
  assert.equal(handle.url, null);
  await adapter.close(handle);
  assert.equal(video.src, '');
  assert.deepEqual(revokedUrls, []);
  await assert.rejects(
    adapter.openInPlace(video, file, {
      role: 'reference',
      sourceMode: 'verified-http-url',
      verifiedSourceUrl: 'https://other.example.invalid/master.mp4'
    }),
    /same-origin/
  );
});

test('HTML video adapter performs the delayed WebKit srcObject load nudge', async () => {
  const { adapter, video } = createHarness();
  const file = fakeFile('webkit.mp4');
  const pending = adapter.openInPlace(video, file, {
    role: 'reference',
    sourceMode: 'srcObject-blob',
    loadDelayMs: 15,
    selectionTimeoutMs: 200
  });
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(video.loadCalls >= 2, 'source assignment should trigger the deferred load() nudge');
  video.videoWidth = 1920; video.videoHeight = 1080; video.duration = 110; video.readyState = 1;
  video.dispatch('loadedmetadata');
  await yieldToMediaContinuation();
  video.readyState = 2;
  video.dispatch('loadeddata');
  const handle = await pending;
  await adapter.close(handle);
});

test('HTML video adapter reports source-selection timeout and releases its Object URL', async () => {
  const { adapter, video, createdUrls, revokedUrls } = createHarness();
  await assert.rejects(
    adapter.openInPlace(video, fakeFile('not-selected.mp4'), {
      role: 'reference',
      sourceMode: 'object-url',
      selectionTimeoutMs: 10
    }),
    error => error?.code === 'RESOURCE_NOT_SELECTED' && error?.stage === 'source-selection'
  );
  assert.equal(video.src, '');
  assert.deepEqual(revokedUrls, [createdUrls[0].value]);
  assert.equal(adapter.getOpenHandleCount(), 0);
});
