# Video Export Benchmark Lab V94

V94は、V93までの測定・診断・プロジェクト保存機能を維持し、測定画面のナビゲーションを補修するとともに、HDR10 / PQ / BT.2020の専用10-bit基準素材を生成する機能を追加したビルドです。

## 配置

- `index.html` と関連ファイルをHTTPSで配信してください。GitHub Pages等の静的ホスティングに対応します。
- `VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4` は既存リポジトリのルートに配置してください。原本は現作業環境にないため、このパッケージには含めていません。
- `file://` や不透明オリジンではIndexedDBが使用できない場合があります。プロジェクト保存を継続利用する場合はHTTPS配信を推奨します。

## V94の追加・修正

- 測定画面に「書き出し比較・採点」と「基準素材ライブラリ」の切り替えナビゲーションを追加。V93で欠落していた素材ライブラリへの導線を修復しました。
- HDR素材ライブラリに「HDR10 PQ / BT.2020・10-bit基準素材ZIPを作成」を追加しました。
- 既定出力は960×540、30 fps、30フレーム（1秒）、`yuv420p10le`。ST 2084 PQ、BT.2020非定輝度行列、limited rangeの10-bitコード値を直接合成します。Canvasや8-bit中間画像は使用しません。
- 生成ZIPにはRAW YUV、SHA-256付きマニフェスト、HEVC Main10用FFmpegコマンド、READMEを含みます。
- ZIP生成、CRC-32、SHA-256、ダウンロードをV94側に内包し、旧スクリプトのローカル関数スコープに依存しない構成にしました。
- Easy採点式と既存のV93測定・診断・保存処理は変更していません。

## HDR10素材のエンコード

生成されるRAWはコンテナメタデータを持ちません。ZIP内の`FFMPEG_HEVC_MAIN10_COMMAND.txt`を使って、`libx265`対応FFmpegでHEVC Main10 MP4へエンコードしてください。エンコード済み標準素材について、960×540・30フレーム、10-bit、BT.2020、PQ、limited range、Mastering DisplayおよびContent Light LevelメタデータをFFprobeで確認済みです。

ZIP内のRAW配置は`VEBL_HDR10/source/`で、付属FFmpegコマンドはこの相対パスを参照します。

このHDR素材はエンコーダー／信号経路の確認用テストチャートです。校正済みマスタリング基準やディスプレイ測定器の代わりではありません。また、VEBLの通常のSDR Canvas解析がPQ/HLG素材を自動でSDRへトーンマッピングする機能ではありません。未対応の伝達特性・フィールド形式は、誤った数値を出さないよう明示的に拒否します。

## 回帰テスト環境

Node.js 22、Python 3、Playwright / Chromium、FFmpeg / FFprobeを使用しました。V94時点の回帰・統合集計は181 / 181 PASSです（HDR10生成10/10、UI/ZIP 8/8、付属FFmpeg実行・FFprobe確認10/10を含む）。内訳・条件は`VEBL_V94_Test_Summary.json`と`VEBL_V94_検証結果.json`を参照してください。

```bash
node VEBL_V94_HDR10_Generator_Test.cjs
python VEBL_V94_HDR10_UI_Runtime_Test.py
python VEBL_V94_FullApp_Runtime_Test.py
python VEBL_V94_VideoLoad_Regression_Test.py
node VEBL_V94_IndexedDB_Transaction_Regression_Test.cjs
node VEBL_V91_NativeSignal_Regression_Test.cjs
node VEBL_V88_ExternalMetric_Regression_Test.cjs
node VEBL_V88_ImportGate_Regression_Test.cjs
node VEBL_V89_Manifest_Integration_Test.cjs
python -m unittest VEBL_V89_Run_Libvmaf_Test.py VEBL_V89_Runner_Integration_Test.py VEBL_V90_NativeMetrics_Test.py -v
python VEBL_V90_Browser_Runtime_Test.py
```

## まだ必要な外部確認・入力

- 公開HTTPSオリジンでの実ナビゲーション、IndexedDBの保存・再読み込み・ブラウザー再起動後の永続性、および複数タブ間のversionchange/blocked実動作は未確認です。現作業環境ではChromiumのナビゲーションが管理者ポリシーでブロックされました。
- 110秒・1920×1080の基準マスターMP4原本が作業環境にないため、実マスターを使った全機能E2EおよびManual × Customの実動画較正は未完了です。必要ファイル名・サイズ・SHA-256は`MASTER_VIDEO_REQUIRED.txt`に記載されています。
- 現環境のFFmpegには`libvmaf`フィルターがありません。VMAF、float_ms_ssim、CAMBIの実測は行っていません。VEBL側は外部JSONの取込・監査に対応します。
- Canva / Clipchamp等の実書き出し動画を用いた外部比較は未実施です。
- GitHub PagesのHTTPS公開先で、IndexedDB永続性と実マスター動画を使ったE2Eを確認してください。現環境ではこれらの外部確認は未完了です。