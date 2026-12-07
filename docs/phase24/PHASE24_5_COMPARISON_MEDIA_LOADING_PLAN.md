# Phase 24.5 — Comparison-video loading accuracy improvement plan

## Objective

Improve the reliability and diagnostic accuracy of loading the comparison / evaluation video (the `export` media role), while keeping reference-master loading and the measurement gate independent and fail-closed.

Core loader and diagnostic changes have been implemented on `main`; this phase is not yet declared complete because the iOS / desktop test matrix still requires real-device validation. Do not change measurement formulas, scoring, sample counts, scene definitions, or automatically transmit local media or diagnostics.

## Current implementation status (2026-12-07)

- Comparison MP4 files with an `.mp4` extension and an empty or generic MIME type are wrapped in a new `File` with `video/mp4` metadata. The byte content is unchanged, and the original selected File remains the measurement input.
- The comparison loader uses an object URL first and attempts Blob `srcObject` on its second attempt when the property is available.
- Source-selection watchdogs now cover Apple mobile WebKit and other browsers; iOS retains its conditional 300 ms `video.load()` nudge.
- Diagnostics retain original and effective MIME types, extension, size, modification time, normalization outcome, source mode, event timeline, and first-frame readiness.
- Export-side events now explicitly record picker open/cancel, file selection, empty selection, load start, stale attempts, successful first-frame readiness, and failure code/stage. The diagnostic JSON also has an `exportState` section with selected-file metadata, loaded dimensions/duration, ready/network state, source selection status, load gate, UI status, and last export event.
- The diagnostic event buffer retains up to 200 events so master-fetch and export-media events are less likely to evict each other.
- Blob URLs are revoked when replaced or after a failed attempt.
- The measurement readiness gate verifies that each decoded video corresponds to the currently selected File, in addition to the existing decoded-frame readiness checks.
- All 89 inline JavaScript blocks passed syntax validation after the implementation.

Physical-device validation and deployment verification remain outstanding. Do not infer actual codec compatibility from the MIME label or `canPlayType()` alone.

## Current evidence

The latest supplied diagnostic was exported at 2026-12-07 02:10:57Z, before the Phase 24.4 code commit at 02:11:09Z. It therefore does not test Phase 24.4.

In that older run:
- The master MP4 fetch returned HTTP 200, the Blob size matched 23,192,943 bytes, and SHA-256 matched the expected digest.
- The reference media element failed source selection in both object-URL and Blob `srcObject` modes, remaining at readyState 0 / networkState 0.
- Automated `play()` calls were rejected with `NotAllowedError`; this is an autoplay/user-activation restriction, not proof of an unsupported codec.
- The diagnostic did not include the selected File MIME type.

Phase 24.4 subsequently added a delayed, conditional iOS `video.load()` attempt, removed the autoplay probe, and added File MIME diagnostics. Its behavior still needs a fresh-device test.

## Planned work

### 1. Establish a clean Phase 24.4 baseline

- Test the current deployed build, not a cached or older page.
- Capture separate reference and comparison/export results.
- Confirm the new `fileType` field and the `ios-forced-load` event when its condition is met.
- Record whether `loadstart`, `loadedmetadata`, `loadeddata`, `canplay`, or `error` fires, with timestamps and ready/network states.
- Do not interpret `NotAllowedError` as a codec failure or use playback success as the sole loading criterion.

### 2. Normalize and validate the selected comparison file

- Record the original filename, extension, File.type, size, and lastModified value.
- Treat an empty or generic MIME type as an explicit diagnostic condition.
- Only consider a typed File wrapper when the extension is `.mp4` and the MIME type is empty or generic; preserve the original bytes and filename metadata.
- Never relabel a file with a specific codec or container profile based only on its extension.
- Keep the original File available for fallback and diagnostics.

### 3. Make comparison loading deterministic

- Apply the same explicit source-selection lifecycle to the comparison element as to the reference element, but keep their attempts, timers, object URLs, errors, and state isolated.
- Use a bounded source strategy: object URL first, then the supported Blob `srcObject` fallback where available; use the conditional iOS load nudge only when the element remains genuinely unselected.
- Ensure every retry cleans up its prior timer and object URL and cannot race a newer attempt.
- Distinguish source-selection timeout, metadata timeout, decode/readiness failure, unsupported media, and user-activation restriction as separate diagnostic outcomes.
- Do not require audible playback. A user-initiated preview may be offered separately if playback is useful.

### 4. Strengthen the comparison readiness contract

A comparison video is ready for measurement only when all required conditions are true:
- The media element is connected and has no MediaError.
- readyState is at least HAVE_CURRENT_DATA.
- videoWidth and videoHeight are positive.
- duration is finite and greater than zero.
- The loaded File identity matches the currently selected comparison File.
- The comparison load gate is explicitly ready.

Re-check the gate immediately before measurement starts. If either reference or comparison is not ready, fail closed and explain which role and stage failed. Do not silently substitute one video for the other.

### 5. Improve diagnostics and user-facing recovery

- Include role, attempt number, source mode, File MIME type, extension, byte size, readyState, networkState, MediaError code, dimensions, duration, src/currentSrc presence, and event timeline.
- Add a concise recovery message that tells the user whether to reselect the file, choose a different MP4 export, or retry after the page has initialized.
- Keep diagnostic export local and user-triggered. No automatic upload.

## Test matrix

| Environment | Reference master | Comparison video |
|---|---|---|
| iOS Safari / iPadOS | auto-fetch + verified hash + decoded readiness | user-selected MP4, object URL and fallback |
| Chrome for iOS | same reference checks | same comparison checks; verify WebKit-specific path |
| Desktop Chrome / Edge | reference baseline | selected MP4 baseline |
| Desktop Safari | reference baseline | selected MP4 baseline |

For each environment, test at least one known-good MP4 and one file with an empty/generic MIME type. Codec-variant testing should use known, documented sample files; do not infer codec support from `canPlayType('video/mp4') === 'maybe'`.

## Acceptance criteria

1. Reference and comparison load states are independently observable and never overwrite one another.
2. The comparison element reaches the readiness contract before measurement can begin.
3. Unsupported or unselected media produces a precise stage-specific error, not a generic load failure.
4. A blocked autoplay attempt does not mark a successfully loaded video as failed.
5. Retries are bounded, race-safe, and clean up resources.
6. Existing SHA-256 verification, 256 samples, 16 scenes, scoring formulas, and Phase 24.2 fail-closed gate remain unchanged.
7. All executable inline JavaScript blocks pass syntax validation, and the test matrix is recorded before declaring the phase complete.

## Out of scope

- Changing score weights, thresholds, or measurement methodology.
- Automatically transcoding user files.
- Uploading user-selected videos or diagnostic data.
- Claiming codec compatibility without an actual decode/readiness result.
