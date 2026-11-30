# Video Export Benchmark Lab (VEBL) — V83

GitHub Pages公開用パッケージです。ZIPを展開し、**展開直下のファイルをGitHubリポジトリの公開ルートへ配置**してください。`index.html`と`VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`は必ず同じ階層に置きます。


## V83：動画読み込みボタンの修正

- 書き出し動画の選択を専用ボタン方式に整理し、非表示ファイル入力をボタンから開きます。
- 選択直後にファイル入力の値をクリアするため、同じ動画を連続して再選択できます。
- `showPicker()`を優先し、非対応・例外時は`click()`へフォールバックします。
- 読み込み中・成功・失敗の状態表示を追加し、失敗時は選択状態と古いメタデータを解除します。
- 読み込み世代番号で競合を防ぎ、遅れて完了した古い処理が最新の選択を上書きしないようにしました。
- V82のメイン採点式、256サンプル・16シーン、PTS補助解析は変更していません。

Node.js回帰テスト：ZIP内の `VEBL_V83_LoadButton_Regression_Test.cjs` を実行してください（6/6 PASS）。実ブラウザーのファイルピッカーE2Eは別途確認が必要です。

## V82の変更点

### 初回動画読み込み

- 内蔵マスターMP4の取得に60秒の通信タイムアウトと最大2回の試行を追加。2回目はキャッシュ再検証を要求します。
- HTTP応答、Content-Length、実Blobサイズ、SHA-256、解像度、尺を確認してから基準動画として読み込みます。
- HTMLVideoElementの準備完了判定を、メタデータ取得と最初のフレームのデコード・Canvas読み出しに分離しました。
- メタデータ30秒、最初のフレーム20秒、読み込み全体60秒の段階別タイムアウトを設定。
- 一時的なネットワーク／タイムアウトは最大2回まで再試行。非対応形式・デコード失敗・Canvas読み出し失敗などは無条件に再試行しません。
- 古い読み込み処理のイベント・URL・タイマーを解放し、新しい選択との競合を抑止します。
- 読み込み段階・失敗コード・再試行回数・readyState/networkState等を直近100件まで記録し、測定レポートに含めます。

### V64連続時間解析のV82化

- HTTPSかつWebCodecs対応環境で、対応するH.264/AVC MP4をMP4 sample PTSに沿ってWebCodecsで復号する経路を追加。
- 最初の対象シーンより前にある最新の適格キーフレームから復号し、VideoFrame.timestampとMP4 sample PTSの全件一致を検証。
- 160×90の縮小輝度画像で7つの動きシーンを解析し、フレームを時刻で対応付けます。
- ReferenceとExportの`presentedFrames`カウンターを動画間で直接比較しません。PTS経路では符号化サンプルindexを別々に記録します。
- AVC MP4/WebCodecsを利用できない場合は従来のrVFC方式へフォールバックし、結果に取得方式と理由を記録します。
- 動きエネルギー比は、基準側の隣接フレーム平均動き量が0.25 luma code value未満のペアを除外し、有効ペア数を別記録します。

**V82でもEasy × Overallのメイン評価（Canvas RGB・256サンプル・16シーン）と既存スコア計算は維持します。** V64/V82連続時間解析は補助診断であり、総合点へ加算しません。

## GitHub Pagesへの配置

1. ZIPを展開します。
2. 展開直下のファイル一式をGitHubリポジトリ `Show928/VideoBench` の公開ルートへアップロードします。
3. GitHubの Settings → Pages で、公開branchと `/ (root)` を設定します。
4. 発行されたHTTPS URLでアクセスします。HTTPS環境でWebCodecs PTS経路を利用できます。

2026-11-30に、V82のindex.html・README・検証資料をShow928/VideoBenchのmainブランチ公開ルートへ反映しました。GitHub Pagesの公開設定・公開URLによる実ブラウザー検証は別途確認が必要です。

## V82の測定手順

1. HTTPS上でアプリを開き、内蔵マスターの「準備完了」を確認します。ローカル`file://`では自動取得できないため、同梱MP4を手動選択してください。
2. 書き出し動画を選択します。読み込みは最初のフレームをCanvasで確認してから完了扱いになります。
3. Easy × Overallで標準16シーンの測定を実行します。既存Canvas RGBの256サンプル評価を実行します。
4. 連続時間解析は、AVC MP4・WebCodecs対応時には`webcodecs-avc-encoded-pts`、その他は`rVFC`フォールバック方式になります。結果欄の取得方式・フォールバック理由を確認してください。
5. 測定結果JSON／CSV ZIPを保存し、`settings.videoLoadDiagnostics`と`settings.continuousTemporalAnalysis`を確認してください。

## 制約・注意

- 内蔵マスターはH.264 High / 1920×1080 / 30fps / yuv420p / BT.709 / 110秒 / 3,300 framesです。
- PTS経路はV78 demuxerが扱う`avc1`/`avc3` H.264 MP4 sample-tableに限定されます。複雑なedit list、fragmented MP4、HEVC/AV1等は対象外で、フォールバックします。
- PTS経路はWebCodecs secure contextが必要です。ファイルサイズ上限は基準・出力それぞれ512 MiBです。解析時は各ファイルをArrayBuffer化するため、メモリに余裕がない端末ではrVFC方式へフォールバックする場合があります。
- PTS経路は各動画の対象区間の前にあるキーフレームから末尾まで復号します。ファイル長・ビットレート・端末性能により処理負荷が変わります。
- PTS間隔の空きは符号化サンプル時刻のギャップです。撮影時にフレームが欠落した原因を確定する指標ではありません。
- 動きエネルギー比のしきい値は0.25 luma code value（160×90縮小画像の画素平均絶対差分）です。低動きペアが除外されるため、シーンによっては比率が`—`になります。有効ペア数と併せて解釈してください。
- V82のNode統合テストは実HTML内の関数・MP4 parserを抽出して実行しますが、動画要素とWebCodecsデコーダーはテストダブルです。実ブラウザーのVideoDecoderによる実フレーム復号を証明するものではありません。
- 本パッケージでは実ブラウザーE2E、Canva／Clipchamp実書き出し、GitHub Pages公開URLでの試験は未実施です。

## 同梱の主なV82資料

- `実装記録_V82.md`：変更点と既知の制約
- `改善ロードマップ_V82.md`：残る実環境検証
- `VEBL_V82_検証結果.json`：静的検査・実MP4 demux・合成統合テストの結果
- `VEBL_V82_Static_Validation.json`：HTML/JavaScript/CSS検査と回帰比較
- `VEBL_V82_Integration_Test.cjs` / `.json`：Node.js統合テスト。`node VEBL_V82_Integration_Test.cjs`で再実行できます。

V76～V81の検証資産・実装記録も履歴として含みます。


## 2026-11-30 追加検証結果

実際に同梱されている基準MP4をFFprobe/FFmpegで検証しました。

- FFprobe：H.264 High / 1920×1080 / yuv420p / BT.709 / 30fps / 110秒 / 3,300フレーム。
- PTS：全3,300件が単調増加。3,299区間はすべて公称30fpsの間隔（許容差1µs以内）。
- FFmpeg：全3,300フレームを2回フルデコードし、エラー0。2回のframemd5結果は完全一致。
- ローカルHTTP取得：HTTP 200、`video/mp4`、23,192,943 bytes、SHA-256一致。
- Chromium実ブラウザー試験：この実行環境の管理ポリシーによりloopback HTTPと`file://`が遮断され、HTTPS/secure-contextでのWebCodecs復号は未検証。
- GitHub Pages：V82ファイルのmain反映後、Pages公開設定・CDN配信・WebCodecs実ブラウザー動作は未確認。

実行条件とコマンドは`VEBL_V82_Master_Decode_Validation.txt`、結果の詳細は`VEBL_V82_RealMedia_Validation.json`、PTS集計は`VEBL_V82_Master_PTS_Audit.json`、全フレームのMD5一覧は`VEBL_V82_Master_Full_Decode.framemd5`を参照してください。

**判定：実MP4のメタデータ・PTS・全フレームFFmpegデコードは合格。実ブラウザー/WebCodecsとGitHub Pagesは環境制約・未デプロイのため未検証であり、V82全体を実環境検証済みとは扱いません。**
