# Phase 24.4 — iOS export media source-selection retry

## Diagnostic findings

The 2026-12-07 Phase24 test confirms that the reference master now loads successfully on the tested Chrome/WebKit environment. It reaches 1920×1080, 110 seconds, and readyState 4 after the Blob `srcObject` fallback.

The selected export video still fails before resource selection:
- Object URL attempt remains at readyState 0 / networkState 0.
- Blob `srcObject` attempt also remains unselected for this export file.
- The automatic `video.play()` call is rejected with `NotAllowedError`, which is an autoplay/user-activation restriction and is not evidence that the MP4 itself is invalid.
- `canPlayType('video/mp4')` returns `maybe`, which indicates MIME-type-level potential support, not proof that the file's actual codecs are supported.

## Changes

- Remove the automatic `video.play()` probe. Loading metadata and the first frame must not depend on autoplay permission; a rejected autoplay promise should not be part of the loader path.
- For Apple mobile WebKit only, after assigning the media source, wait 300 ms. If the element is still `HAVE_NOTHING` and `NETWORK_EMPTY`, record `ios-forced-load` and call `video.load()` exactly once for that attempt.
- Keep the existing 8-second source-selection timeout and alternate source-mode retry.
- Add the selected File's `type` to load-start and source-attached diagnostics, and retain it in source-selection failure diagnostics.
- Continue recording actual `src`, `currentSrc`, `srcObject`, connection, preload, and readiness states.

## Preserved behavior

- The master MP4 file-size and SHA-256 verification are unchanged.
- The 256-sample / 16-scene plan, score formulas, weights, and result calculations are unchanged.
- Phase24.2 fail-closed measurement-start checks remain active.
- No automatic upload or external diagnostics transfer was added.

## Static validation

- All 89 executable inline JavaScript blocks parsed successfully.
- The new deferred-load timer is cleared with the attempt's other timers.
- This change still requires confirmation on the target iPad / Chrome for iOS. The export File MIME type in the previous diagnostic was not recorded, so the new logs will help distinguish MIME metadata from WebKit source-selection behavior.
