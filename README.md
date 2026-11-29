# Video Export Benchmark Lab (VEBL) — V81

このZIPはGitHub Pages公開用です。ZIPを展開し、**ZIP直下のファイルをGitHubリポジトリの公開ルートへ配置**してください。`index.html`と`VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`は同じ階層に置きます。

## V81で追加したこと

- Easy × Overallの通常測定（Canvas RGB・256サンプル）を維持したまま、独立したネイティブYUV補助診断を追加。
- 16シーンそれぞれから既存256サンプルの中央値位置を1点選択（16/256点、6.25%）。
- V78のMP4 demux結果を使って測定時の期待時刻をencoded sample PTSへ対応付け、許容誤差内であることを確認。
- 基準動画・書き出し動画を同じブラウザーのWebCodecs VideoDecoderで全フレーム復号し、出力PTS全件がMP4 sample PTSと一致することを要求。
- 選択16フレームのVideoFrame `copyTo()`プレーンを読み込み、offset/strideの行パディングを除去してY/U/Vを比較。
- Y/U/V別にプールMAE、RMSE、MSE、PSNR、最大誤差、P99、完全一致率を集計。
- ブラウザー・OS・codec・pixel format・bit depth・解像度・VideoFrame colorSpaceをコホート情報として記録。
- JSONレポート、CSV結果ZIP、プロジェクト履歴へV81補助診断を保存。測定を先に保存した後でも、同じ実験記録へ補助結果を追記更新できるように変更。

**V81のYUV指標は補助情報です。正式なCanvas RGBスコア、Overall score、既存の配点には一切加算しません。** 比較条件が合わないときはYUV比較を行わず、既存Canvas RGB結果を維持します。

## GitHub Pagesへの配置

1. ZIPを展開します。
2. 展開直下のファイル一式をGitHubリポジトリ `Show928/VideoBench` の公開ルートへアップロードします。
3. GitHubの Settings → Pages で、利用するbranchと `/ (root)` を設定します。
4. 発行されたHTTPS URLでアプリを開きます。GitHubへのアップロード・commitはこのパッケージ作成では実施していません。

## V81の実行手順

1. デスクトップ版Chrome/Edgeなど、HTTPS上でWebCodecs `VideoDecoder` に対応するブラウザーを使用します。
2. Easy × Overallで標準16シーンの測定を完了します。既存Canvas RGBの256サンプル結果が先に作られます。
3. 結果画面の「ネイティブYUV補助診断（V81）」で実行します。
4. 基準動画と書き出し動画の両方を全フレーム復号し、16シーン各1フレームを保存・比較します。全フレームのPTS一致が確認できない場合は診断を失敗扱いにします。
5. プロジェクトへ保存します。先に測定結果を保存していた場合も、補助診断後に保存操作を行うと、同じ実験記録と詳細レポートへ補助情報を追記します。
6. JSONダウンロード、測定結果ZIP、履歴の各出力を利用できます。

## 比較・合否の読み方

- `MEASURED`：両方のデコードとPTS検証が完了し、寸法・pixel format・完全なVideoFrame colorSpaceが一致してY/U/V差分を集計できました。
- `PIXEL_IDENTICAL`：比較した16フレームのY/U/Vコード値が全て一致。
- `PIXEL_DIFFERENCES_MEASURED`：コード値の差を測定。どちらのデコーダー出力が正しいかは自動判定しません。
- `YUV_NOT_COMPARABLE`：寸法、pixel format、またはcolorSpaceが一致・確定できず、YUV指標を算出していません。
- `CANVAS_RGB_FALLBACK` / `NOT_RUN_CANVAS_RGB_RETAINED`：ブラウザー非対応、未実行、または処理失敗。Canvas RGBの既存結果だけを保持します。
- V81のYUV結果はCanvas RGBの正式スコアと別表示・別集計です。コホートが異なる結果を混ぜません。

## 制約・注意

- V81は **16/256サンプル（6.25%）** の代表点補助診断です。全256点のネイティブYUV測定ではありません。
- 両動画を全フレーム復号します。ファイルサイズ上限は各MP4 128 MiB、選択フレームの両動画合計プレーン保持上限は192 MiBです。復号時間・一時メモリは端末と動画によって変わります。
- 対応MP4はV78 demuxerの限定的なH.264 MP4 sample-table形式です。fragmented MP4、HEVC/AV1、複雑な複数edit listなどは対象外です。
- VideoFrame `copyTo()`が返すY/U/Vはブラウザーデコーダー出力です。符号化前の元画素やFFmpegの独立RAWデータと同一であるとは限りません。
- `VideoFrame.colorSpace`にはクロマサンプル位置（chroma siting）が含まれないため、その条件は独立確認できません。
- 比較には寸法・pixel format・primaries・transfer・matrix・fullRangeの完全一致が必要です。未確定・不一致の場合は比較を停止します。
- 10/12bitサンプルのコード値範囲外を検出した場合は無効値として扱います。
- Node統合テストはfake VideoDecoder test doubleを使う合成テストです。実ブラウザーのE2Eや実際のVideoDecoderを通った証拠ではありません。
- 本環境では実ブラウザーWebCodecs E2E、FFmpeg RAWとの実画素値照合、Canva/Clipchamp実書き出し回帰試験を未実施です。HTTPSでの利用環境で検証してください。
- `VEBL_V81_Integration_Test.cjs`はNode.jsで実行できますが、fake decoder test doubleによるテストです。

## 同梱の主なV81資料

- `実装記録_V81.md`：実装範囲と未検証事項
- `改善ロードマップ_V81.md`：次の開発段階
- `VEBL_V81_検証結果.json`：静的検査・合成テスト・ファイルハッシュ
- `VEBL_V81_SelfTest.json`：13項目の自己テスト結果
- `VEBL_V81_Integration_Test.cjs` / `.json`：fake WebCodecsによる再現可能な合成統合テスト

V76～V80の検証資産・実装資料も継承しています。
