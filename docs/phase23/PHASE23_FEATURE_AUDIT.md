# VEBL Phase 23 — Feature Parity Update

## V64 status

V64 continuous-time analysis is wired into the standalone runner for Easy × Overall. It acquires browser-presented decoded frames via `requestVideoFrameCallback`, downsamples to 160×90 Rec.709 luma, pairs reference/export samples using the V94-derived 0.55-frame matching tolerance, and reports continuity gaps, presented-frame skips, temporal difference-of-differences, motion-energy ratio, direction similarity, and freeze/duplicate candidates.

The latest Chromium short-fixture run captured **48/54 frames (88.89% coverage)**, with **43 temporal pairs** and no V64 capture errors. The run was classified **partial**, not fully complete, because frame coverage was below the 90% scene acceptance threshold.

V64 is supplementary. It is not added to the six weighted categories or overall score. It is also not an encoded PTS audit: the data represents browser-presented decoded frames.

## Exports

When V64 frames are available, the UI can download a temporal frame CSV and the result ZIP adds `continuous-temporal-frames.csv` and `continuous-temporal-scenes.csv`. If no V64 rows exist (for example Manual × Overall Generic), the V64 CSV action remains disabled and the result ZIP keeps its original seven entries.

## Validation scope

The integration is validated by a runner-level test that exercises the Easy Overall branch and excludes Manual Overall Generic, a browser-level rVFC capture smoke on one short MP4 scene, and a ZIP test of both the seven-file and nine-file forms.

This does not constitute official V94 parity acceptance. The 110-second official master is verified by hash in the GitHub audit but has not been transferred into the local browser test filesystem. Full seven-scene V64 and Easy Overall 256-sample master E2E therefore remain pending.