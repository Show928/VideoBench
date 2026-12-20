'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function sectionBetween(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, 'source markers must exist: ' + startMarker);
  return html.slice(start, end);
}

test('export and master file inputs each have exactly one associated label', () => {
  const inputs = html.match(/<input\b[^>]*>/g) || [];
  const labels = html.match(/<label\b[^>]*>/g) || [];

  for (const pair of [
    { inputId: 'exportFile', labelId: 'veblSelectExportVideo' },
    { inputId: 'veblMasterFileInput', labelId: 'veblSelectUniversalMaster' }
  ]) {
    const inputTags = inputs.filter(tag => new RegExp('\\bid="' + pair.inputId + '"').test(tag));
    const labelTags = labels.filter(tag => new RegExp('\\bid="' + pair.labelId + '"').test(tag));
    assert.equal(inputTags.length, 1, pair.inputId + ' must exist exactly once');
    assert.equal(labelTags.length, 1, pair.labelId + ' must exist exactly once');
    assert.match(inputTags[0], /\btype="file"/);
    assert.match(labelTags[0], new RegExp('\\bfor="' + pair.inputId + '"'));
  }
});

test('both controls use the shared picker wrapper after DOM assembly', () => {
  const exportStart = html.indexOf('class="vebl-file-picker vebl-file-picker--export"');
  assert.ok(exportStart >= 0);
  const exportMarkup = html.slice(exportStart, html.indexOf('</div>', exportStart));
  assert.ok(exportMarkup.indexOf('id="exportFile"') < exportMarkup.indexOf('id="veblSelectExportVideo"'));

  assert.match(
    html,
    /const masterPicker=document\.createElement\('div'\);masterPicker\.className='vebl-file-picker vebl-file-picker--master';masterPicker\.append\(masterInput,masterButton\)/
  );
});

test('the shared input is clipped while the visible label remains a normal-flow trigger', () => {
  const start = html.indexOf('.vebl-file-picker{');
  const end = html.indexOf('/* iOS/WebKit media activation', start);
  assert.ok(start >= 0 && end > start);
  const css = html.slice(start, end);

  assert.match(css, /\.vebl-file-picker \.vebl-file-picker__input\{[^}]*position:absolute;[^}]*width:1px!important;[^}]*height:1px!important;[^}]*clip-path:inset\(50%\)/s);
  assert.match(css, /\.vebl-file-picker__trigger\{[^}]*display:flex;[^}]*width:100%;/s);
  assert.match(css, /input:focus-visible\s*\+\s*\.vebl-file-picker__trigger/);
  assert.match(css, /input:disabled\s*\+\s*\.vebl-file-picker__trigger/);
  assert.doesNotMatch(css, /\.vebl-file-picker__input\{[^}]*inset:0/s);
  assert.doesNotMatch(css, /\.vebl-file-picker__input\{[^}]*height:100%/s);
});

test('the old full-size overlay and JavaScript picker proxies are removed', () => {
  assert.doesNotMatch(html, /vebl-export-picker-anchor/);
  assert.doesNotMatch(html, /showPicker\s*\(/);
  assert.doesNotMatch(html, /fileInput\.click\(\)/);
  assert.doesNotMatch(html, /picker\.onclick\s*=/);
});

test('export selection keeps click, cancel, validation and load handling on the real input', () => {
  const block = sectionBetween(
    "const api=window.VEBL?.engine,input=$('exportFile'),picker=$('veblSelectExportVideo');",
    'api.events.onMediaMetadata(detail=>'
  );

  assert.match(block, /input\.addEventListener\('click',event=>\{\s*input\.value='';/);
  assert.match(block, /input\.addEventListener\('cancel',/);
  assert.match(block, /input\.addEventListener\('change',async event=>/);
  assert.match(block, /input\.value='';if\(!file\)/);
  assert.match(block, /api\.inputs\.loadExport\(file\)/);
  assert.match(block, /file-selection-rejected/);
});

test('master selection keeps same-file reselection and cancellation diagnostics', () => {
  const match = html.match(/const fileInput=\$\('veblMasterFileInput'\);if\(fileInput\)\{([\s\S]*?)initialize\(\);/);
  assert.ok(match, 'master file input initialization must exist');
  const block = match[1];

  assert.match(block, /fileInput\.addEventListener\('click',event=>\{fileInput\.value='';/);
  assert.match(block, /fileInput\.addEventListener\('cancel',/);
  assert.match(block, /fileInput\.addEventListener\('change',\(\)=>\{/);
  assert.match(block, /fileInput\.value='';if\(file\)selectMasterFile\(file\)/);
});

test('analysis locking disables real inputs and mirrors the disabled state on labels', () => {
  const lock = sectionBetween(
    'function setControlsLocked(locked){',
    'function describeProgressTask'
  );

  assert.match(lock, /#exportFile/);
  assert.match(lock, /#veblMasterFileInput/);
  assert.doesNotMatch(lock, /#veblSelectExportVideo|#veblSelectUniversalMaster/);
  assert.match(html, /vebl-file-picker__input:disabled\s*\+\s*\.vebl-file-picker__trigger/);
});

test('progress badges and media previews are anchored to the shared picker wrappers', () => {
  const referenceInput = html.slice(
    html.indexOf('<script data-runtime-module="runtime/01p_standalone_reference_media_input.js">'),
    html.indexOf('</script>', html.indexOf('<script data-runtime-module="runtime/01p_standalone_reference_media_input.js">'))
  );
  const exportInput = html.slice(
    html.indexOf('<script data-runtime-module="runtime/01o_standalone_export_media_input.js">'),
    html.indexOf('</script>', html.indexOf('<script data-runtime-module="runtime/01o_standalone_export_media_input.js">'))
  );
  assert.match(html, /\$\('exportFile'\)\?\.closest\('\.vebl-file-picker'\)/);
  assert.match(html, /\$\('veblMasterFileInput'\)\?\.closest\('\.vebl-file-picker'\)\?\.insertAdjacentElement\('afterend',badge\)/);
  assert.match(referenceInput, /getElementById\(pickerInputId\)\?\.closest\('\.vebl-file-picker'\)/);
  assert.match(exportInput, /getElementById\(pickerInputId\)\?\.closest\('\.vebl-file-picker'\)/);
});

test('the teal and amber picker appearance rules remain attached to the visible controls', () => {
  assert.match(html, /class="primary vebl-export-picker vebl-file-picker__trigger"[^>]*for="exportFile"/);
  assert.match(html, /class="vebl-file-picker__trigger vebl-reference-picker"[^>]*for="veblMasterFileInput"/);
  assert.match(html, /#veblVideoInputPane #veblSelectUniversalMaster\s*\{\s*border-color:\s*var\(--vebl-ui-teal\)\s*!important;\s*background:\s*var\(--vebl-ui-teal\)\s*!important;\s*color:\s*#fff\s*!important;/);
  assert.match(html, /#veblVideoInputPane #veblSelectExportVideo\s*\{\s*border-color:\s*#d8b77d\s*!important;\s*background:\s*#fbf4e8\s*!important;\s*color:\s*#78501a\s*!important;/);
});
