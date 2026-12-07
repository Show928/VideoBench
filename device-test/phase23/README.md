# VEBL Phase 23 — Device Test Build

This directory adds a self-contained Phase 23 browser test candidate without replacing the repository-root V94 `index.html`.

## Open the test build

If GitHub Pages is enabled for this repository and deploys the `main` branch from the repository root, open:

`https://show928.github.io/VideoBench/device-test/phase23/`

The direct source is `index.html`. It can also be downloaded and opened locally. For IndexedDB persistence/restart testing, use HTTPS or localhost; opaque `file://` origins may reject IndexedDB.

## Phase 23 features

- V64 continuous temporal capture in Easy × Overall.
- Browser-presented frames via `requestVideoFrameCallback`.
- 160×90 Rec.709 luma analysis.
- V64 remains a supplementary diagnostic; it is excluded from the weighted overall score.
- Temporal frame/scene CSV export and result ZIP additions when V64 rows exist.

## Verification boundary

Phase 23 regression and package checks are recorded in `VEBL_PHASE23_Verification.json` and `VEBL_PHASE23_PACKAGE_AUDIT.json`.

The short Chromium fixture captured 48/54 frames (88.89%) and was marked partial due to missed frames. This is not a complete seven-scene acceptance test.

The official reference master is `VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4` (23,192,943 bytes; SHA-256 `6dadb504ff3886050e5b9a4f8c1c308608b62a61f47e5a5625804ece238eed37`). Its identity was checked against the repository audit, but full new-engine execution against that video remains pending.

Still pending: official-master Easy Overall 256-sample E2E, seven-scene V64 acceptance, Manual Custom calibration, HTTPS/localhost IndexedDB persistence, full V67–V90 runner integration, external native metrics, and legacy-engine removal.

This directory is a device-test candidate, not a final production release. Do not remove the existing root app or mark the overall V94 parity gate complete until those tests pass.
