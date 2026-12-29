'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {pathToFileURL} = require('node:url');
const path = require('node:path');

test('unified navigation works without archived pages or workspace buttons', {timeout:120000}, async () => {
  const browser = await chromium.launch({
    executablePath:process.env.VEBL_CHROMIUM || undefined,
    args:['--no-sandbox']
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
    await page.waitForSelector('.vebl-app-ready #openLab');
    assert.deepEqual(await page.evaluate(() => {
      const ids = Array.from(document.querySelectorAll('[id]'), el => el.id);
      return ids.filter((id,i) => ids.indexOf(id)!==i);
    }), []);
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:850});
      await page.click('#openLab');
      const groups = page.locator('#lab>.lab-group');
      assert.equal(await groups.count(),10);
      for(const group of await groups.all()){
        const ok=await group.evaluate(el=>{
          el.open=true;
          const view=el.querySelector('.lab-view');
          const fits=view.clientWidth>0 && view.offsetHeight>0 && document.documentElement.scrollWidth<=innerWidth+1;
          el.open=false;
          return fits;
        });
        assert.ok(ok);
      }
      await page.click('#closeLab');
      await page.click('#veblTitleScreen [data-vebl-theme-toggle]');
      await page.click('[data-title-mode="manual"]');
      const domains=await page.locator('[data-manual-area]').evaluateAll(nodes=>nodes.map(el=>el.dataset.manualArea));
      assert.equal(domains.length,5);
      for (const id of domains) {
        await page.click('[data-manual-area="'+id+'"]');
        const state = await page.evaluate(()=>({
          mode:VEBL.engine.workflow.getMode().mode,
          selected:window.__veblCurrentManualDomain.id,
          count:window.__veblGetCustomSamplingSnapshot().sceneCount,
          fits:document.documentElement.scrollWidth<=innerWidth+1
        }));
        assert.equal(state.mode,'manual');
        assert.equal(state.selected,id);
        assert.ok(state.count>0 && state.fits);
        await page.click('#veblChangeManualDomain');
      }
      await page.click('#veblManualBackTitle');
      await page.click('[data-title-mode="easy"]');
      assert.equal(await page.evaluate(()=>window.__veblGetCustomSamplingSnapshot()),null);
      assert.equal(await page.evaluate(()=>VEBL.engine.settings.snapshot().sampleCount),256);
      await page.click('#veblBackToTitle');
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
