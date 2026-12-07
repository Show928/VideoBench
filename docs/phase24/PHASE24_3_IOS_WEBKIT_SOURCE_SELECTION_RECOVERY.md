# Phase 24.3 — iOS WebKit media source-selection recovery

## Diagnostic basis

The 2026-12-07 Phase24 diagnostics show that the master MP4 is downloaded and SHA-256 verified, but both the Blob-backed `srcObject` path and the Object URL path time out before any recorded `loadstart` / `loadedmetadata` event. The video element remains at `readyState=0` and `networkState=0`. The same failure occurs for both automatic retrieval and manual file selection.

This points to media-source selection / decode startup rather than HTTP delivery or file identity.

## Changes

- Detect Chrome for iOS (`CriOS`) and Firefox for iOS (`FxiOS`) explicitly, in addition to iPad/iPhone platform detection.
- For Apple mobile WebKit, remove the `hidden` / `display:none` state from the two video elements and keep them as a 2×2 CSS-pixel, low-opacity surface inside the viewport. This preserves a rendered media element for WebKit media startup while keeping it unobtrusive.
- Prefer an Object URL on the first Apple mobile WebKit attempt; use Blob `srcObject` as the alternate attempt when supported.
- On Apple mobile WebKit, use `preload="metadata"`, set `muted` and `playsInline`, and do not call `video.load()` after assigning the new `src` / `srcObject`. Source assignment itself initiates media resource selection; avoiding the extra call also avoids a known class of WebKit Blob-URL event irregularities.
- Request muted playback on Apple mobile WebKit to prompt first-frame decoding. Pause only after a frame has been rendered and verified through Canvas.
- Add an 8-second resource-selection watchdog. If the media element remains at `HAVE_NOTHING` and `NETWORK_EMPTY`, record `RESOURCE_NOT_SELECTED` and immediately try the alternate source mode rather than spending the full metadata timeout.
- Extend diagnostics with `src`, `currentSrc`, `srcObject` type, `isConnected`, CSS class, preload mode, and `canPlayType('video/mp4')`, plus `progress` / `playing` events.

## Preserved behavior

- Master MP4 file-size and SHA-256 verification remain unchanged.
- The 256-sample / 16-scene plan, score formulas, weights, and scoring pipeline remain unchanged.
- Phase24.2's fail-closed measurement-start guard remains in place.
- No automatic upload or external diagnostics transfer was added.

## Static validation

- All 89 executable inline JavaScript blocks parsed successfully.
- Confirmed the WebKit surface, iOS detection, metadata preload, no post-assignment `load()` on Apple mobile WebKit, muted playback kick, watchdog, source diagnostics, and Phase24.2 start guard.
- Real iPad / Chrome for iOS runtime behavior still requires verification after GitHub Pages deploys this commit.
