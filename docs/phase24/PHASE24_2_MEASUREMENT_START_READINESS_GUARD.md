# Phase 24.2 — Measurement start readiness guard

## Purpose

Prevent measurement from starting until both the reference video and the exported video have completed media loading and first-frame decoding.

## Changes

- Treat an absent video-load gate as **not ready**. The previous readiness calculation treated a missing gate as ready.
- Add a strict media-element readiness check for both video elements:
  - The element is connected to the document.
  - `readyState >= HAVE_CURRENT_DATA`.
  - Decoded video width and height are non-zero.
  - Duration is finite and greater than zero.
  - No `MediaError` is present.
- Combine the media-element checks with the per-role load gate. Both `source` and `export` must report `ready`.
- Recalculate readiness immediately before measurement starts and reject the run unless the current gate explicitly reports `allowed: true` and `bothLoadsReady: true`.
- Apply the same fail-closed condition to the Engine API and the standalone measurement engine, so alternate entry points cannot bypass the check.
- Include the media-element readiness snapshot in the measurement gate for diagnosis.

## User-visible behavior

- While either video is loading, the Analyze action remains unavailable.
- If either video fails, has no decoded frame, or loses valid metadata, the Analyze action remains unavailable and the status explains which video needs attention.
- Once both videos have completed loading and first-frame verification, the readiness gate can enable measurement, subject to the existing measurement-setting validations.

## Preserved behavior

- No changes to the master MP4, file-size check, or SHA-256 verification.
- No changes to the 256-sample / 16-scene sampling plan.
- No changes to score formulas, weights, or report calculations.
- No external telemetry or automatic upload was added.

## Static validation

- 89 executable inline JavaScript blocks parsed successfully.
- All five intended code replacements were matched exactly before the file update.
- Browser / iPad runtime behavior still requires a real-device check after GitHub Pages deploys the new commit.
