# Phase 24.6 — Device validation and diagnostic evidence

## Status

Diagnostic instrumentation is committed. Physical-device validation is still pending and this phase must not be marked complete until the test matrix below is recorded from actual browsers.

## Objective

Make Phase 24.5 media-load failures easier to localize on iOS/WebKit and desktop browsers, without changing the media source strategy, measurement rules, scoring, sample count, or scene definitions.

## Changes in this phase

The local, user-triggered Phase 24 diagnostics JSON now includes:

- `measurementReadiness`: the current measurement gate snapshot, including `allowed`, `reason`, `bothLoadsReady`, each media load-gate state, and whether each loaded media resource matches the currently selected file.
- `mediaElements.reference` and `mediaElements.export`: element-level state for both video roles, including connection state, ready/network state and labels, MediaError code/message, dimensions, duration, paused/muted/playsInline/preload, presence of `src` / `currentSrc` / `srcObject`, srcObject type, and `canPlayType('video/mp4')`.

The diagnostic snapshot records only whether source attributes/current sources exist; it does not include the actual media URL. The JSON continues to be generated locally after the user presses the diagnostics button. No selected video or diagnostic is automatically uploaded.

## Device test procedure

Use the deployed GitHub Pages build after a fresh reload. Do not rely on a tab that may still be running a cached build. Export a separate diagnostics JSON after each scenario and keep the browser, OS, build/commit, and scenario noted alongside it.

1. Confirm reference/master initialization independently. Record whether size and SHA-256 verification pass, followed by video metadata and first-frame readiness.
2. Select a known-good MP4 as the comparison video. Record original File.type, extension, size, and whether MIME normalization occurred.
3. Repeat with an MP4 whose File.type is empty or generic, if available.
4. Test cancelling the file picker and selecting a file again. Confirm stale attempts do not overwrite the newer selection.
5. Repeat the comparison-video test after a page reload. Do not infer codec support from the extension or MIME label.

## Browser matrix

| Environment | Reference/master | Comparison/export | Status |
|---|---|---|---|
| iPadOS Safari | Cold and warm page load; verify bytes, SHA-256, metadata, first frame | Known-good MP4; empty/generic MIME MP4; cancel/reselect | Pending device evidence |
| Chrome on iOS/iPadOS | Same reference checks | Same comparison scenarios; record WebKit-specific events | Pending device evidence |
| macOS Safari | Reference baseline | Known-good and empty/generic MIME MP4 | Pending device evidence |
| Desktop Chrome | Reference baseline | Known-good and empty/generic MIME MP4 | Pending device evidence |
| Desktop Edge | Reference baseline | Known-good and empty/generic MIME MP4 | Pending device evidence |

Chrome on iOS is a separate application test, but it uses Apple's WebKit browser engine; do not count it as a Blink-engine test.

## Reading the diagnostics

- `measurementReadiness.bothLoadsReady` should be `true` before measurement can start.
- Each role must report a ready load gate, a connected element, readyState at least `HAVE_CURRENT_DATA` (2), positive width and height, finite positive duration, no MediaError, and a match with the currently selected File.
- `mediaElements` and the event timeline should be read together. For example, a role that remains at `HAVE_NOTHING` / `NETWORK_EMPTY` with no current source points to source selection, while a role that reaches metadata but not current data points to first-frame readiness/decode.
- `canPlayMp4: "maybe"` is not proof that the selected file's codecs can be decoded.
- A playback/autoplay rejection is not itself a media-load failure. The loader must not depend on audible playback.
- Reference and comparison results must be reviewed independently. Never substitute one media role for the other.

## Acceptance criteria

1. The reference and comparison roles are independently observable in the same diagnostic export.
2. Both roles satisfy the existing fail-closed readiness contract before measurement.
3. A failed role can be assigned to source selection, metadata, first-frame/decode, or a MediaError stage using the event timeline and element snapshot.
4. Reselecting a file cannot allow a stale attempt to replace the current selection.
5. The diagnostics contain no actual media URL and no automatic upload is introduced.
6. The existing master size/SHA-256 checks, 256-sample / 16-scene configuration, and all scoring/measurement formulas remain unchanged.
7. Actual browser-matrix evidence is recorded before Phase 24.6 is declared complete.

## Current verification boundary

The source code and diagnostics contract have been inspected and updated. This does not constitute a physical iPad/iPhone test, a desktop browser test, or proof that the GitHub Pages deployment has completed. Those results remain pending until exported diagnostics from the listed environments are reviewed.


## Diagnostic evidence received before the HTTPS fallback

A diagnostic exported at `2026-12-07T07:13:42.673Z` showed:

- The master asset returned HTTP 200 with exactly 23,192,943 bytes.
- SHA-256 matched the expected master digest.
- Attempt 1 (`object-url`) and attempt 2 (`srcObject-blob`) both remained at readyState 0 / networkState 0, with no MediaError and no media `loadstart` event.
- The selected export/comparison File was empty, so this run contains no evidence about the comparison-video loader.

This isolates the failure to reference-video source selection after the verified fetch. It does not establish an unsupported codec.

## Hash-verified HTTPS fallback added

After the evidence above, the automatic reference-master path gained one additional, bounded attempt:

1. The master is fetched and its byte count and SHA-256 are checked as before.
2. The first two source attempts remain unchanged: object URL, then Blob `srcObject` on Apple mobile WebKit.
3. Only when the fetch digest exactly matches the expected digest, and only when the browser is classified as Apple mobile WebKit, attempt 3 assigns the same-origin HTTPS response URL to the reference video element and calls `load()` immediately.
4. The measurement input remains the already verified File. The existing metadata, first-frame, selected-file identity, and SHA-256 checks remain required before measurement.

The new attempt is recorded as `sourceMode: "verified-http-url"` and `event: "verified-http-load-called"`. This is a targeted compatibility fallback, not yet a proven fix. The next real-device run must confirm whether it reaches `loadstart`, `loadedmetadata`, and `first-frame-ready`.

Manual reference-file selection and the comparison/export loader do not receive this HTTPS fallback because they do not have a corresponding hash-verified same-origin asset URL.


## Comparison-video diagnostics UI added

The comparison-video card now has its own **「比較動画の診断ログを保存」** button. Its JSON is separate from the master-load diagnostics and contains an independent rolling buffer of up to 500 `role: "export"` events, so reference/master activity cannot evict the comparison-video event timeline.

The export-specific timeline includes:

- Picker open request, picker invocation, cancel, and empty-selection events.
- Selected file name, extension, File.type, byte size, and lastModified.
- Loader attempt number, source mode, MIME normalization details, media events, ready/network states, dimensions, duration, and MediaError.
- Final first-frame readiness, selected-file identity, load gate, and stage-specific failure.
- A compact snapshot of the comparison video element and its measurement-readiness contribution.

The dedicated export JSON omits actual `src`, `currentSrc`, Blob URL, and load URL values; it records only whether those sources are present. It is generated on-device only after the user clicks the comparison diagnostics button. No file or diagnostic is automatically uploaded.

The separate export diagnostics can be saved even when no comparison file has been selected or when loading fails. This is intentional: picker cancellation and no-file states are useful evidence too.


## Comparison-video failure evidence and immediate-load diagnostic

A comparison-only diagnostic exported at `2026-12-07T07:34:43.298Z` confirmed that the file picker and File handoff succeeded:

- Selected file: `新しいプロジェクト.mp4`, 39,815,407 bytes, `video/mp4`.
- Attempt 1 assigned an Object URL; attempt 2 assigned the File as Blob `srcObject`.
- Both attempts remained at readyState 0 / networkState 0 and ended with `RESOURCE_NOT_SELECTED`.
- The failure was reported before metadata, first-frame, or MediaError stages. The final `selection.selected: false` is expected because the failed loader clears the selected File; the earlier event rows preserve the selected-file metadata.
- No conclusion about the file's actual codec can be drawn from `canPlayMp4: "maybe"`.

The evidence is similar in broad terms to documented WebKit Blob-media loading irregularities, but it is not an exact match for WebKit bug 270772: that report describes missing later events after a Blob URL had progressed to `loadedmetadata`, while this diagnostic failed earlier, before source selection. Treat it as context rather than proof of the same defect.

The next diagnostic patch makes the Object URL attempt call `video.load()` immediately after assigning the source on Apple WebKit, preserving the existing 300 ms empty-state retry. It also records the before/after state of each `load()` call and the computed style / bounding rectangle / viewport intersection of the media element. The Blob `srcObject` attempt keeps its existing deferred retry behavior. This is a targeted test, not yet a confirmed fix.

## Next comparison-video test

After the updated GitHub Pages build is available, select the same comparison file and save the comparison-only diagnostics again. Check for:

- `media-load-call` with trigger `apple-webkit-object-url-immediate`
- `media-load-call-returned` and any `media-load-call-threw`
- `media-loadstart`, `metadata-ready`, and `first-frame-ready`
- `mediaElement.rendered.intersectsViewport`, computed display/visibility/opacity, and the element rectangle

If the immediate Object URL attempt still fails, retain the log and compare the next Blob `srcObject` attempt before changing the codec or rewriting the loader.
