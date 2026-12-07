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

## Repository status

- GitHub source was read only. No branch, commit, push, or synchronization was performed.