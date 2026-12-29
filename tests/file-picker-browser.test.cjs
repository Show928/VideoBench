'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const currentHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
};

async function startServer() {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      response.writeHead(200, { 'content-type': mimeTypes['.html'] });
      response.end(currentHtml);
      return;
    }

    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const filePath = path.resolve(root, relative);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }

    fs.readFile(filePath, (error, buffer) => {
      if (error) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        'content-type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
      });
      response.end(buffer);
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    server,
    baseUrl: 'http://127.0.0.1:' + address.port
  };
}

async function openMeasurementScreen(browser, url, viewport) {
  const page = await browser.newPage({ viewport });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*.mp4', route => route.fulfill({ status: 404, contentType: 'video/mp4', body: '' }));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('#veblTitleScreen [data-title-mode="easy"]').waitFor({
    state: 'visible',
    timeout: 20000
  });
  await page.locator('#veblTitleScreen [data-title-mode="easy"]').click();
  await page.locator('#veblVideoInputPane').waitFor({
    state: 'attached',
    timeout: 20000
  });
  for (const id of ['veblSelectExportVideo', 'veblSelectUniversalMaster']) {
    await page.locator('#' + id).waitFor({ state: 'visible', timeout: 15000 });
  }
  await page.locator('#veblMasterFallbackHelp').waitFor({ state: 'visible', timeout: 15000 });
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  return { page, pageErrors };
}

async function pickerMetrics(page) {
  return page.evaluate(() => {
    const ids = ['veblSelectUniversalMaster', 'veblSelectExportVideo'];
    return Object.fromEntries(ids.map(id => {
      const element = document.getElementById(id);
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const card = element.closest('.panel') || element.closest('.filebox');
      const cardRect = card.getBoundingClientRect();
      const cardChildren = Array.from(card.children).map(child => {
        const childRect = child.getBoundingClientRect();
        const childStyle = getComputedStyle(child);
        return { tag: child.tagName, id: child.id, className: child.className, display: childStyle.display, position: childStyle.position, marginTop: childStyle.marginTop, y: childRect.y, height: childRect.height };
      });
      const wrapper = element.closest('.vebl-file-picker') || element;
      const wrapperRect = wrapper.getBoundingClientRect();
      const wrapperStyle = getComputedStyle(wrapper);
      const pickerInput = wrapper.querySelector('input');
      return [id, {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        cardX: cardRect.x,
        cardY: cardRect.y,
        cardWidth: cardRect.width,
        cardChildren,
        marginTop: style.marginTop,
        marginBottom: style.marginBottom,
        wrapperY: wrapperRect.y,
        wrapperHeight: wrapperRect.height,
        wrapperMarginTop: wrapperStyle.marginTop,
        wrapperGap: wrapperStyle.rowGap,
        inputPosition: pickerInput ? getComputedStyle(pickerInput).position : 'none',
        backgroundColor: style.backgroundColor,
        color: style.color,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        padding: style.padding,
        borderTopWidth: style.borderTopWidth,
        borderTopStyle: style.borderTopStyle,
        borderTopColor: style.borderTopColor,
        borderRadius: style.borderTopLeftRadius
      }];
    }));
  });
}

test('Chromium picker UI keeps both selectors accessible and opens native file chooser from both labels', {
  timeout: 120000
}, async () => {
  const { server, baseUrl } = await startServer();
  let browser;
  try {
    fs.mkdirSync(path.join(root, 'test-results', 'file-picker-ui'), { recursive: true });
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });

    for (const viewport of [
      { width: 1440, height: 900, label: 'desktop' },
      { width: 390, height: 844, label: 'mobile-width' }
    ]) {
      const current = await openMeasurementScreen(
        browser,
        baseUrl + '/',
        { width: viewport.width, height: viewport.height }
      );
      try {
        await current.page.screenshot({ path: path.join(root, 'test-results', 'file-picker-ui', 'current-' + viewport.label + '.png'), fullPage: true });
        const currentMetrics = await pickerMetrics(current.page);
        for(const item of Object.values(currentMetrics)){
          assert.ok(item.width>0 && item.height>=36 && item.x>=0 && item.x+item.width<=viewport.width+1,viewport.label+' picker geometry');
          assert.notEqual(item.inputPosition,'none');
        }

        if (viewport.label === 'desktop') {
          await current.page.evaluate(() => {
            window.__pickerChangeCounts = { export: 0, master: 0 };
            document.getElementById('exportFile').addEventListener('change', () => {
              window.__pickerChangeCounts.export += 1;
            });
            document.getElementById('veblMasterFileInput').addEventListener('change', () => {
              window.__pickerChangeCounts.master += 1;
            });
          });

          const sample = {
            name: 'file-picker-reselection.mp4',
            mimeType: 'video/mp4',
            buffer: Buffer.from('browser picker regression fixture')
          };

          const firstExportChooser = current.page.waitForEvent('filechooser');
          await current.page.locator('#veblSelectExportVideo').click();
          await (await firstExportChooser).setFiles(sample);
          await current.page.waitForFunction(() => window.__pickerChangeCounts.export === 1);
          assert.equal(await current.page.locator('#exportFile').inputValue(), '');

          const secondExportChooser = current.page.waitForEvent('filechooser');
          await current.page.locator('#veblSelectExportVideo').click();
          await (await secondExportChooser).setFiles(sample);
          await current.page.waitForFunction(() => window.__pickerChangeCounts.export === 2);
          assert.equal(await current.page.locator('#exportFile').inputValue(), '');

          const masterChooserPromise = current.page.waitForEvent('filechooser');
          await current.page.locator('#veblSelectUniversalMaster').click();
          const masterChooser = await masterChooserPromise;
          assert.equal(masterChooser.isMultiple(), false);
        }
        assert.deepEqual(current.pageErrors, [], viewport.label + ' page errors');
      } finally {
        await current.page.close();
      }
    }
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});


test('Firefox and WebKit activate both associated file inputs and allow export reselection', {
  timeout: 180000
}, async () => {
  const { server, baseUrl } = await startServer();
  const engines = [
    { name: 'Firefox', launcher: firefox },
    { name: 'WebKit', launcher: webkit }
  ];
  const failures = [];

  try {
    for (const engine of engines) {
      let browser;
      try {
        browser = await engine.launcher.launch({ headless: true });
        const { page, pageErrors } = await openMeasurementScreen(
          browser,
          baseUrl + '/',
          { width: 1280, height: 800 }
        );

        await page.evaluate(() => {
          window.__crossEngineChanges = 0;
          document.getElementById('exportFile').addEventListener('change', () => {
            window.__crossEngineChanges += 1;
          });
        });

        const sample = {
          name: 'cross-engine-reselection.mp4',
          mimeType: 'video/mp4',
          buffer: Buffer.from('cross-engine file picker fixture')
        };

        const firstChooserPromise = page.waitForEvent('filechooser');
        await page.locator('#veblSelectExportVideo').click();
        await (await firstChooserPromise).setFiles(sample);
        await page.waitForFunction(() => window.__crossEngineChanges === 1);
        assert.equal(await page.locator('#exportFile').inputValue(), '');

        const secondChooserPromise = page.waitForEvent('filechooser');
        await page.locator('#veblSelectExportVideo').click();
        await (await secondChooserPromise).setFiles(sample);
        await page.waitForFunction(() => window.__crossEngineChanges === 2);
        assert.equal(await page.locator('#exportFile').inputValue(), '');

        const masterChooserPromise = page.waitForEvent('filechooser');
        await page.locator('#veblSelectUniversalMaster').click();
        const masterChooser = await masterChooserPromise;
        assert.equal(masterChooser.isMultiple(), false);

        assert.deepEqual(pageErrors, [], engine.name + ' page errors');
        await page.close();
      } catch (error) {
        failures.push({ engine: engine.name, message: error.message });
      } finally {
        if (browser) await browser.close();
      }
    }
    assert.deepEqual(failures, [], 'cross-engine file picker failures');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('keyboard navigation shows the picker focus ring and Space opens both file choosers across engines', {
  timeout: 180000
}, async () => {
  const { server, baseUrl } = await startServer();
  const engines = [
    { name: 'Chromium', launcher: chromium, launchOptions: { args: ['--no-sandbox'] } },
    { name: 'Firefox', launcher: firefox, launchOptions: {} },
    { name: 'WebKit', launcher: webkit, launchOptions: {} }
  ];
  const failures = [];

  try {
    for (const engine of engines) {
      let browser;
      try {
        browser = await engine.launcher.launch({ headless: true, ...engine.launchOptions });
        const { page, pageErrors } = await openMeasurementScreen(
          browser,
          baseUrl + '/',
          { width: 1280, height: 800 }
        );

        await page.evaluate(() => {
          window.__keyboardPickerChanges = 0;
          document.getElementById('exportFile').addEventListener('change', () => {
            window.__keyboardPickerChanges += 1;
          });
        });

        const focusPickerByKeyboard = async (inputSelector, triggerSelector) => {
          const input = page.locator(inputSelector);
          await input.focus();
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');

          assert.equal(
            await input.evaluate(element => document.activeElement === element),
            true,
            engine.name + ' ' + inputSelector + ' must be reachable by keyboard'
          );
          assert.equal(
            await input.evaluate(element => element.matches(':focus-visible')),
            true,
            engine.name + ' ' + inputSelector + ' must match :focus-visible after keyboard navigation'
          );

          const focusStyle = await page.locator(triggerSelector).evaluate(element => {
            const style = getComputedStyle(element);
            return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
          });
          assert.notEqual(
            focusStyle.outlineStyle,
            'none',
            engine.name + ' ' + triggerSelector + ' must display the keyboard focus ring'
          );
          assert.equal(
            focusStyle.outlineWidth,
            '3px',
            engine.name + ' ' + triggerSelector + ' must retain the designed 3px focus ring'
          );
        };

        const sample = {
          name: 'keyboard-picker-reselection.mp4',
          mimeType: 'video/mp4',
          buffer: Buffer.from('keyboard file picker regression fixture')
        };

        await focusPickerByKeyboard('#exportFile', '#veblSelectExportVideo');
        const firstExportChooserPromise = page.waitForEvent('filechooser');
        await page.keyboard.press('Space');
        const firstExportChooser = await firstExportChooserPromise;
        assert.equal(firstExportChooser.isMultiple(), false);
        await firstExportChooser.setFiles(sample);
        await page.waitForFunction(() => window.__keyboardPickerChanges === 1);
        assert.equal(await page.locator('#exportFile').inputValue(), '');

        await focusPickerByKeyboard('#exportFile', '#veblSelectExportVideo');
        const secondExportChooserPromise = page.waitForEvent('filechooser');
        await page.keyboard.press('Space');
        const secondExportChooser = await secondExportChooserPromise;
        await secondExportChooser.setFiles(sample);
        await page.waitForFunction(() => window.__keyboardPickerChanges === 2);
        assert.equal(await page.locator('#exportFile').inputValue(), '');

        await focusPickerByKeyboard('#veblMasterFileInput', '#veblSelectUniversalMaster');
        const masterChooserPromise = page.waitForEvent('filechooser');
        await page.keyboard.press('Space');
        const masterChooser = await masterChooserPromise;
        assert.equal(masterChooser.isMultiple(), false);

        assert.deepEqual(pageErrors, [], engine.name + ' page errors');
        await page.close();
      } catch (error) {
        failures.push({ engine: engine.name, message: error.message });
      } finally {
        if (browser) await browser.close();
      }
    }

    assert.deepEqual(failures, [], 'keyboard picker regressions');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
