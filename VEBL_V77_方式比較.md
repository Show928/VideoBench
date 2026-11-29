# VEBL V77 ブラウザー処理経路評価

## 結論
現段階ではEasy × Overallの既定経路をCanvas RGBのまま維持する。WebCodecsはnative decoded frameを別系統で扱う次期試作の第一候補とする。FFmpeg.wasmは独立照合/代替経路とするが、最初から既定経路へ採用しない。

## 方式比較

| 方式 | VEBLでの役割 | 強み | 主要な制約 | 判断 |
|---|---|---|---|---|
| HTMLVideoElement + Canvas | 現行Easy × Overall | 既存256サンプル、rVFC同期、スコア継続性 | browser decode/color conversion後の8bit RGB | 既定として維持 |
| WebCodecs VideoDecoder + VideoFrame.copyTo | 次期native decoded-frame試作 | decoded VideoFrameのformatとtimestampを扱い、copyToでバッファへ取得できる | API対応差、secure context、container demuxは別途必要。実際のformat/plane layout検査が必要 | 第一候補 |
| FFmpeg.wasm | browser内での別解析/クロスチェック | Worker内でFFmpeg処理、入力データを端末内で処理できる | core/worker資産の配布、メモリと処理時間、zscale/libzimgを含むcustom core確認。multi-threadはSharedArrayBuffer等の条件が必要 | 補助候補 |
| 外部FFmpeg | 基準/参照検査 | 現V75/V76のzscale・RAW処理を再利用しやすい | 別途コマンド実行とRAW受け渡し | 基準経路として維持 |

## WebCodecsを選ぶ理由
WebCodecsはVideoFrameを提供し、`copyTo()`でバッファへデータをコピーできる。戻り値の各planeにはoffsetとstrideがあり、行パディングを考慮する必要がある（MDN）。一方、WebCodecs API自体はMP4などのcontainerからEncodedVideoChunkを取り出すdemuxを提供しないため、Mediabunny等のdemuxライブラリを組み合わせる必要がある（MDN）。

## FFmpeg.wasmを既定にしない理由
公式ドキュメントではWorkerを介した実行とcore資産のロードが示され、multi-thread版にはSharedArrayBufferが必要とされる。公式性能比較でもネイティブFFmpegより低速な例が公開されている（特定の古いChrome/FFmpeg構成であり、現在の端末性能を予測する数値には使用しない）。zscaleが配布coreに含まれるかは別途確認が必要。

## V77のブラウザー検査結果
- 実行環境：HeadlessChrome 144.0.0.0、隔離HTMLハーネス。
- Canvas 2D sRGB readback：PASS。作成した赤パッチはRGBA(255,0,0,255)。
- requestVideoFrameCallback：APIあり。
- VideoFrame：APIあり。
- VideoFrame.copyTo：Canvas由来BGRA frameのRGBA出力がPASS。16 bytes、offset 0、stride 8、赤ピクセルの値一致。
- OffscreenCanvas/Worker/WebAssembly：APIあり。
- SharedArrayBuffer=false、crossOriginIsolated=false。
- secureContext=false。VideoDecoderはsecure contextを要するため、このハーネスではAPI可用性を判定できない（非対応と断定しない）。GitHub Pages HTTPS上で再検査が必要。
- ネイティブYUV抽出：未検査。Canvasから作成したVideoFrameのテスト結果をソース動画YUV抽出の証明として扱わない。

## Easy × Overallへ今すぐ統合しない理由
1. 現行スコアはCanvas RGBに定義され、既存実験との連続性がある。
2. Canvas由来frameのcopyToはMP4 demux/VideoDecoder出力のnative formatを確認していない。
3. 実際のVideoFrame.format、timestamp、colorSpace、visibleRect、各plane offset/strideの検査が終わっていない。
4. browser間・codec間の再現性を調べていない。

## 次段階の受入基準
- GitHub Pages HTTPS上でVideoDecoder.isConfigSupportedが実行できること。
- 同梱Master MP4のdemuxと全フレーム decodeが成功すること。
- decode outputのformat/timestamp/colorSpace/visibleRectを記録すること。
- copyToはformatを省略したsource format copyを試し、返された全planeのoffset/stride/plane sizeを検証すること。
- PTS・frame count・plane bytesをffprobe/FFmpeg結果と照合すること。
- Chromium/Chrome、Safari等で対応差を測定すること。
- Easy scoreへ統合する場合も、Canvas指標とnative YUV指標を別記録・別コホートにすること。

## 参考仕様・公式資料
- MDN VideoFrame.copyTo: https://developer.mozilla.org/en-US/docs/Web/API/VideoFrame/copyTo
- MDN WebCodecs API (demux not provided): https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API
- W3C WebCodecs Working Draft 2026-11-19: https://www.w3.org/TR/2026/WD-webcodecs-20261119/
- ffmpeg.wasm Overview: https://ffmpegwasm.netlify.app/docs/overview/
- ffmpeg.wasm Usage (multi-thread SharedArrayBuffer prerequisite): https://ffmpegwasm.netlify.app/docs/getting-started/usage/
- ffmpeg.wasm Performance: https://ffmpegwasm.netlify.app/docs/performance/
