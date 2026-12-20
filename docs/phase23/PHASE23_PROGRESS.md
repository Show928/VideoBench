# VEBL Phase 23 — Standalone V64 Runner Integration

Date: 2026-12-07  
Base: Phase 22 V64 DOM-free numeric core + Phase 21 official-master audit

## Implemented

- Integrated V64 continuous-time capture into the standalone HTMLVideoElement media adapter.
- Capture uses browser-presented frames from `requestVideoFrameCallback` and 160×90 Rec.709 luma frames.
- Standalone runner invokes V64 for Easy × Overall only, across the seven motion scenes in the V94 scene model.
- V64 results are stored in the measurement result envelope and report JSON. V64 remains a supplementary diagnostic and is excluded from the weighted overall score.
- Enabled the existing V64 CSV action when captured frame rows are available.
- Extended the result ZIP with `continuous-temporal-frames.csv` and `continuous-temporal-scenes.csv` when V64 frames exist. Without V64 frame data, the original seven-file result ZIP is retained.
- Updated runner/media adapter versions to 1.1.0 and registered Phase 23 in the runtime manifest.

## Verification

- Node regression: 45/45 test files PASS.
- Runner regression: Easy Overall invokes V64 once; Manual Overall Generic does not invoke V64.
- Result ZIP regression: original output remains 7 entries; with V64 frame data the archive has 9 entries and both temporal CSV files.
- Chromium browser regression: 24/24 checks PASS; page errors: 0.
- Latest rVFC browser smoke on a 4-second, 30fps MP4: 48/54 frames captured (88.89%); 43 temporal pairs; capture errors: 0. The scene status was `partial` because browser-presented frames were missed. This is one-scene fixture coverage, not the seven-scene official-master acceptance test.
- Runtime JavaScript syntax: 89/89 PASS. Split script references and standalone inline script blocks match the 89-module manifest order.
- Static HTML: 884 unique IDs, no duplicate IDs. CSS: 32 blocks, zero parse errors.

## Important limitations

- The 110-second official master was hash-verified in the GitHub repository audit but has not been materialized in the local browser test filesystem. Easy Overall 256-sample master E2E, seven-scene V64 master acceptance, and Manual Custom master calibration remain unrun.
- The current V64 browser smoke is only a short one-scene fixture test. Coverage varies with browser scheduling; missed frames are explicitly recorded rather than hidden.
- V64 measures browser-presented decoded frames at 160×90. It is not a full encoded PTS-stream audit and does not contribute to the weighted score.
- One expected IndexedDB `SecurityError` occurs in the opaque-origin `page.set_content` harness. Durable persistence/restart behavior needs HTTPS or localhost testing.
- VMAF, float_ms_ssim, CAMBI, native YUV processing, full V67–V90 runner integration, and legacy-engine removal remain pending.

## Repository status — 2026-12-07 snapshot

- At the time of this snapshot, GitHub source was read only. No branch, commit, push, or synchronization was performed.

## 2026-12-18 — Standalone measurement execution policy

### Implemented

- The active measurement action now always invokes `VEBL.standaloneMeasurementUI.start()`.
- The former fallback to `__veblStartMeasurement` has been removed from the application engine API. If the standalone runner is unavailable, measurement fails closed with an actionable error instead of silently switching engines.
- Cancellation now targets the standalone runner only; it no longer falls back to `__veblCancelMeasurement`.
- The existing engine selector remains checked and keeps its existing dimensions, CSS, text and placement. Its click action is prevented so the user cannot switch the active calculation path back to the legacy engine.
- The standalone UI bridge now reports the standalone route as enabled unconditionally.

### Verification scope

- GitHub Actions run [#50321079553](https://github.com/Show928/VideoBench/actions/runs/50321079553) on commit `6efb7ffff353cdebb44d7a67bebba324a641e21a`: **77/77 Node tests passed, 0 failed**.
- The four new standalone-only tests passed: standalone start/cancel routing, fail-closed behavior, always-enabled standalone bridge, and selector appearance/lock behavior.
- The existing Chromium / Firefox / WebKit regression suite in the same workflow completed successfully.

- Added `tests/standalone-engine-only.test.cjs` with Node VM tests for standalone start/cancel routing, fail-closed behavior when the new runner is absent, and the selector's checked/style invariants.
- The existing project CI command is `node --test tests/*.test.cjs`; the new test is included by that glob.
- This update changes the active calculation entry point only. It does not claim full V94 parity or a reduction in downloaded HTML size.

### Remaining compatibility dependencies

- `runtime/01_legacy_measurement_engine.js` remains bundled because current input/media loading, readiness, settings and some report/diagnostic bridges still consume APIs it defines.
- `runtime/09_legacy_workspace_compatibility.js` remains because project/workspace migration and legacy data handling are still present; deleting it wholesale would remove more than dead compatibility code.
- The legacy implementation remains available as a reference for parity work, but the normal measurement action no longer calls its start/cancel entry points.

### Removal gates

1. Replace the remaining input, metadata, readiness and settings adapters with standalone-owned contracts.
2. Verify result presentation, exports, history migration and restore without relying on legacy measurement state.
3. Pass official-master Easy Overall 256-sample, Manual Custom and seven-motion-scene V64 acceptance tests.
4. Verify IndexedDB persistence and reload/restore on HTTPS or localhost.
5. Run the full Chromium, Firefox and WebKit regression suite and compare screenshots at the current supported viewport sizes.

Until these gates pass, the old runtime must not be deleted or reported as fully retired.

## 2026-12-20 — Standalone results and session history

### Implemented

- The standalone UI bridge now exposes a last-run snapshot containing the result envelope, the exact request, report, and whether the same reference/export File objects are still selected.
- Automatic session-history capture now consumes the standalone run snapshot and its own request workflow rather than `VEBL.engine.results.last()`, `VEBL.engine.inputs.snapshot()`, or the legacy current-input check.
- Measurement readiness labels now use the shared media-resource snapshot plus the standalone run snapshot.
- The engine facade now routes preview and sample CSV / score CSV / report JSON / continuous-temporal CSV / result ZIP actions only to the standalone result. When no standalone result exists, those actions fail closed with a clear message instead of invoking legacy output functions.
- The result facade now sources last report / run / current-input status from the standalone UI bridge and the shared result model.
- The history record format, IndexedDB schema, and legacy-history import path are unchanged.

### Remaining compatibility dependencies

- The visible upload/readiness flow and master loader still call the legacy engine input/loading APIs.
- Settings still use the normalized settings model with a DOM compatibility binding; the legacy engine reads parts of that model for its retained readiness and compatibility routines.
- Workspace/project compatibility and old IndexedDB migration code remain bundled.
- The 67xxxx legacy measurement engine module remains bundled as a reference/compatibility implementation; its normal start/cancel, preview, exports, and automatic history capture paths are no longer the active calculation/output route.

### Verification

- Added regression tests for standalone history capture source, result/output fail-closed behavior, and result-facade isolation.
- The current workflow run will be recorded after the new tests execute. These changes do not establish full V94 master parity or HTTPS persistence/restart acceptance.


## 2026-12-20 — Input, settings, workflow and readiness state isolation

### Implemented

- The engine facade now reads current video files and metadata from the shared media-resource adapter, and checks result currency against the standalone run's selected File identities. It no longer reads the legacy engine's input-snapshot globals.
- The engine facade reads and updates the normalized settings model directly. A small UI-only binding synchronizes programmatic settings changes back to the existing controls; legacy settings aliases remain only for the bundled compatibility implementation.
- Workflow mode/scope now live in an independent `VEBL.measurementWorkflow` model. The existing workspace UI subscribes to that model, and legacy mode functions are compatibility wrappers.
- Measurement readiness is computed from the shared media snapshot, normalized settings validation, workflow mode and required standard-master conditions. The active start action no longer reads the legacy `__veblGetMeasureGateState` or calls `__veblUpdateAnalyze` to decide whether the new runner may start.
- The retained legacy engine's readiness-update hook now delegates to the new readiness model rather than overwriting the active runner's readiness state.

### Remaining compatibility dependencies

- Reference/master and export video loading still use the legacy media-loading functions because retry, iOS user-gesture loading, cancellation, progress diagnostics and preview ownership have not yet been migrated.
- Reset still uses the legacy reset routine so in-flight loads can be cancelled safely and the master loader can restore its retained File/URL.
- Some diagnostic modules still consume old report globals and other legacy compatibility exports.
- The workspace/project compatibility module remains bundled for older workspace database migration; it is not safe to delete as a whole.

### Verification

- Added tests for input-state facade isolation, settings-model isolation, workflow-model isolation and readiness calculation.
- Browser CI and official-master acceptance remain separate gates; the exact 110-second master, Easy Overall 256-sample, Manual Custom and seven-scene V64 parity tests are not claimed by these state-isolation tests.


## 2026-12-20 — Legacy UI report/readiness references removed from active facades

### Implemented

- The retained workspace compatibility layer now obtains its input snapshot, current-input check, last report, last run, readiness, hash and readiness refresh through the shared Engine API.
- The master-loader UI reads selected files and readiness from the shared Engine API instead of falling back to the old engine globals.
- Reproducibility, spatial quality and color/banding UI report views now read the active standalone report through `VEBL.engine.results.last()`.
- Engine status now derives busy/cancellation/phase state from the shared execution model and standalone runner, rather than the retired engine's busy flag.
- The engine facade contract version is now 1.7.0.

### Remaining compatibility dependencies

- The reference-master and export media loader still delegates to the existing media-loading implementation. It owns retry policy, iOS user-gesture loading, event progress, video preview placement and active-load supersession.
- Reset still delegates to the compatibility implementation so it can cancel active loads, revoke their URLs and let the master loader restore the verified master.
- Some diagnostics still depend on legacy V65–V73 globals and report compatibility fields.
- Workspace/project legacy database import and project-scoped backup code remain in the compatibility module.

### Verification

- The CI run for the latest source commit is recorded below after completion.
- These source changes do not claim V94 measurement parity or official-master acceptance.


## 2026-12-20 — Diagnostic sample context is explicit

### Implemented

- V65 spatial diagnostics and V66 color/banding diagnostics now accept the sample's scene index as an explicit argument.
- The legacy measurement reference implementation passes the scene index directly to the measurement wrapper rather than mutating `window.__veblV65CurrentSceneIndex`.
- The temporary global scene-context variable and its cleanup path have been removed. This avoids cross-sample shared state and keeps V65/V66 diagnostic ownership explicit.

### Verification

- Added a regression test proving the legacy engine and V65/V66 modules no longer reference `__veblV65CurrentSceneIndex` and that scene context is passed as an argument.
- GitHub Actions run [#50565645376](https://github.com/Show928/VideoBench/actions/runs/50565645376), on source commit `f6c8ff1d26f20cb9a13e53c5b34408cdae461654`: **92/92 tests passed, 0 failed**. The workflow installed Chromium, Firefox and WebKit and completed the existing browser regression steps.


## 2026-12-20 — Legacy media I/O isolated behind one compatibility bridge

### Implemented

- Added `runtime/01n_media_input_compatibility_bridge.js` as the only boundary to the retained legacy reference/export loader, input reset, load-progress notifications, load-event diagnostics and load-gate snapshot.
- The engine API now calls `VEBL.mediaInputBridge` for load and reset operations; the master-loader UI and export-file UI use that bridge for notifications and diagnostics.
- A repository-wide scan of identifiers exported by the legacy engine confirms that all six remaining direct legacy media-I/O APIs are consumed only by this compatibility bridge. Other active modules no longer call those legacy globals directly.
- This is an isolation step, not a replacement of the old loader implementation. Retry, iOS user-gesture fallback, object-URL cleanup, progress diagnostics, in-flight cancellation and verified-master restoration still run inside the legacy implementation.

### Verification

- Added dedicated tests for the compatibility bridge contract and the rule that only the bridge may reference the legacy media-I/O globals.
- GitHub Actions run [#50566537967](https://github.com/Show928/VideoBench/actions/runs/50566537967), source commit `4742071cbdf90c3163c2d2cce0c08c7f69a54f1d`: **94/94 tests passed, 0 failed**. The workflow installed Chromium, Firefox and WebKit and completed all existing regression steps.

## 2026-12-20 — Reference/export media loading migrated; legacy loader removed

### Implemented

- Added `runtime/01p_standalone_reference_media_input.js` and routed reference-master selection through `VEBL.standaloneReferenceMediaInput`.
- Expanded the standalone export controller (`runtime/01o_standalone_export_media_input.js`) to own comparison-video loading, bounded retry, cancellation and iOS recovery.
- Preserved the existing native file inputs, associated labels, picker wrappers and status/badge presentation. On Apple mobile WebKit, both roles retain the visible inline preview and explicit tap-to-retry behavior; playback is not required to establish readiness.
- Retained the bounded source strategies:
  - Desktop: Object URL.
  - Apple mobile WebKit: Object URL, followed by Blob `srcObject` when source selection fails.
  - Reference master only: same-origin HTTPS fallback is permitted only after the master loader verifies the expected byte size and SHA-256.
- Retained MP4 MIME normalization for selected `.mp4` files whose `File.type` is empty or generic; the original selected File remains the measurement input and identity.
- Added adapter-level source-selection timeout handling and a first-frame Canvas readback check. Stale loads are cancelled before replacement, and cleanup only releases a source still owned by that operation.
- Removed the retired `loadVideo()` implementation, `__veblLoadReferenceFile`, `__veblLoadExportFile`, and the old v68 pending-load/generation state from the active HTML runtime.
- Kept a narrow readiness synchronization shim (`__veblSetLegacyMediaLoadedFile`) for the existing readiness UI and retained the old input-reset routine behind the routing facade; this does not route media loading back through the old loader.

### Preserved behavior

- The master size check and SHA-256 verification in `runtime/11_universal_master_loader.js` remain unchanged.
- Easy × Overall remains 256 samples across 16 scenes.
- Sampling rules, synchronization policy, category weights, score formulas, result schema and page layout/CSS were not changed.
- History import, workspace/project database migration and legacy diagnostic compatibility were not removed in this media-loader migration.

### Verification

- GitHub Actions run [#50590678890](https://github.com/Show928/VideoBench/actions/runs/50590678890), source commit `05b2f90950a7980a82e94f7d33f1e3580919b428`: **108/108 tests passed, 0 failed**. The workflow installed Chromium, Firefox and WebKit and completed the browser regression steps.
- GitHub Pages deployment run [#50590677768](https://github.com/Show928/VideoBench/actions/runs/50590677768) completed successfully for the same source commit.
- Static scan: 92 runtime modules, no duplicate runtime module tags, and no remaining active `loadVideo()`, `__veblLoadReferenceFile`, `__veblLoadExportFile`, `v68PendingVideoLoad` or `v68VideoLoadGeneration` definitions/references in `index.html`.

### Remaining compatibility dependencies and validation boundary

- `runtime/01_legacy_measurement_engine.js` and `runtime/09_legacy_workspace_compatibility.js` remain bundled. They still contain legacy measurement/report and workspace/project database migration behavior.
- Input reset still uses the legacy reset routine as a compatibility boundary so result invalidation, state cleanup and the universal-master restore flow remain intact.
- Some V65–V73 diagnostic/report compatibility fields and old workspace import paths still depend on legacy globals.
- Actual iPadOS Safari / Chrome for iOS device validation remains pending. Playwright WebKit CI is not a substitute for physical-device validation.
- Official-master 256-sample V94 parity acceptance, seven-scene V64 acceptance, Manual Custom master parity and persistent-origin history restore remain separate acceptance gates.

## 2026-12-20 — Shared readiness consolidation and CI failure root-cause review

### Implemented

- Removed the duplicated V82 `v82LoadedMediaFile` / `getVideoLoadReadiness()` gate from the retained measurement UI.
- The UI now calls `VEBL.engine.readiness.refresh()` and derives the Analyze button and gate state from the shared media-resource snapshot, settings model and workflow model.
- Removed the temporary `__veblSetLegacyMediaLoadedFile` synchronization shim and the unused `__veblVideoLoadGate` global. The media-input bridge obtains load progress from `VEBL.mediaInputDiagnostics`.
- Added regression assertions that the old readiness state and compatibility shim remain absent.

### Root cause of the failed CI runs

- Run [#50591573760](https://github.com/Show928/VideoBench/actions/runs/50591573760) failed 3 of 108 tests.
- Two failures were stale source-pattern assertions, not runtime failures: one expected the old direct `window.VEBL?.engine?.readiness?.refresh?.()` expression after the implementation had moved to a local `engine` variable; another expected `__veblSetLegacyMediaLoadedFile` after the duplicated legacy readiness state had intentionally been removed.
- The remaining failure was one Chromium Playwright `filechooser` event timeout (`waitForEvent` default 30-second timeout). The exact browser-level trigger was not captured by the test's failure diagnostics.
- The keyboard file-picker test passed on the next run [#50591677188](https://github.com/Show928/VideoBench/actions/runs/50591677188) and on the final run [#50591889977](https://github.com/Show928/VideoBench/actions/runs/50591889977), without changes to the picker markup/CSS, `runtime/34_dual_upload_progress_result.js`, `runtime/39_media_input_ui.js`, or the keyboard test itself. The first event timeout is therefore classified as a non-reproducible CI/browser event flake, not a confirmed application regression.
- The final readiness assertion failures were corrected by checking the new shared-readiness behavior and the deliberate absence of the obsolete state, rather than checking implementation-specific source strings from the previous version.

### Final verification

- GitHub Actions run [#50591889977](https://github.com/Show928/VideoBench/actions/runs/50591889977), commit `03f144dffef74f4244ccc752c0170507a9545e46`: **108/108 tests passed, 0 failed**. The browser suite includes Chromium, Firefox and WebKit; the keyboard file-picker test passed across all three.
- GitHub Pages deployment run [#50591888981](https://github.com/Show928/VideoBench/actions/runs/50591888981) completed successfully.
- A source scan confirms the duplicate V82 readiness identifiers and the retired media-loader function/global wrappers are absent from the active HTML runtime.

### Remaining caveat

- The one Chromium file-chooser timeout is not reproducible in subsequent runs, but the test currently does not emit a full DOM/focus/page-error snapshot when the chooser event times out. Add that diagnostic payload if the timeout recurs. Physical iPadOS Safari / Chrome for iOS validation remains a separate pending acceptance step.

## 2026-12-20 — Final readiness compatibility aliases removed

### Implemented

- Removed the remaining `window.__veblGetMeasureGateState` and `window.__veblUpdateAnalyze` globals.
- The legacy UI's local `updateAnalyze()` now refreshes the shared engine readiness directly; the measurement-start path independently reads `window.VEBL.engine.readiness.refresh()` before starting the runner.
- Removed the final fallback uses and exports of `__veblNotifyVideoLoad` and `__veblRecordVideoLoadEvent`; standalone media controllers now publish progress and diagnostics only through `VEBL.mediaInputDiagnostics` and the shared event channel.
- The only retained legacy media operation behind the bridge is input reset, which still coordinates result invalidation, cleanup and verified-master restoration.

### Verification and failure review

- Removing the compatibility aliases caused two expected stale source-pattern tests in run [#50592201285](https://github.com/Show928/VideoBench/actions/runs/50592201285). They still required the aliases that the code had just removed; no browser or measurement runtime test failed.
- Updated those tests to assert direct shared-engine readiness and the absence of the obsolete aliases.
- Final GitHub Actions run [#50592212617](https://github.com/Show928/VideoBench/actions/runs/50592212617), source commit `b3f7264cee3faf2b8697dc0e71ce9c2595ece9f3`: **108/108 tests passed, 0 failed**. The keyboard picker test passed across Chromium, Firefox and WebKit.
- GitHub Pages deployment run [#50592211582](https://github.com/Show928/VideoBench/actions/runs/50592211582) completed successfully for that source commit.
- Final static scan: no `loadVideo()`, old loader globals, v68/v82 duplicate readiness state, legacy readiness aliases, or legacy progress/diagnostic wrapper globals remain in `index.html`.

## 2026-12-20 — Input reset fully moved to standalone media controllers

### Implemented

- Removed the legacy `resetMeasurementInputs()` / `__veblResetMeasurementInputs` path. The media-input bridge now owns reset orchestration.
- Reset refuses to mutate state while the standalone runner, shared execution model or engine reports a busy measurement.
- When idle, reset invalidates the prior result, resets the shared execution model, dispatches `vebl:inputs-reset`, refreshes shared readiness and updates the status view.
- The reference and export standalone controllers both subscribe to `vebl:inputs-reset`; each aborts an in-flight load, closes its active media handle, clears its selected File/media state and publishes an idle progress event.
- The bridge no longer calls a legacy media reset function. Its remaining result invalidation/status calls are UI/state compatibility hooks, not media loading or media cleanup.

### Reset regression tests

- Added a reference-controller reset test: selected File is cleared, metadata returns to unloaded, and the open media handle count returns to zero.
- Added an export-controller reset test: selected File and URL are cleared, and the active media handle is closed.
- The bridge test verifies busy reset is rejected without side effects.
- A first version of the bridge test accidentally counted the `vebl:media-input-bridge-ready` initialization event as a reset call. This was a test-harness event-filter/order issue; the initialization event is now excluded and routing assertions no longer depend on array position.
- GitHub Actions run [#50592943899](https://github.com/Show928/VideoBench/actions/runs/50592943899), source commit `f93a29b7fae8ea4246d14c58c49781bb74bc724e`: **110/110 tests passed, 0 failed**. This includes the new reference and export reset-event tests and the Chromium/Firefox/WebKit browser suite.
- GitHub Pages deployment run [#50592943209](https://github.com/Show928/VideoBench/actions/runs/50592943209) completed successfully.

### Status correction

- This entry supersedes earlier notes in this log and the parity matrix that said reset still depended on the legacy reset routine. No legacy media-loader or media-reset global remains in the active HTML runtime.
- The legacy measurement engine and workspace/project compatibility module are still bundled for their remaining measurement/report and data-migration responsibilities.
