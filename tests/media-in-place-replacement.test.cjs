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

  load() {}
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
  const document = { createElement: () => new FakeVideo() };
  const window = { VEBL: Object.create(null) };
  vm.runInNewContext(moduleSource, {
    window,
    document,
    URL: urlApi,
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
