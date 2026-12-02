# Video Export Benchmark Lab (VEBL) — V84

GitHub Pages公開用です。`index.html`と`VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`は同じ階層に配置します。

## V84：マニュアル測定精度の第1段階

- マニュアル × 総合に512点（32点/scene）・1,024点（64点/scene）を追加。
- 16シーン内の隣接フレームペアを均等配置。256 / 512 / 1,024の計画は決定的に再生成できます。
- 基準ファイルが内蔵マスターとSHA-256一致する場合、基準側の提示フレームを30fpsの期待PTSと照合。
- AVC/H.264 MP4の出力はcomposition PTS索引を作り、`requestVideoFrameCallback.mediaTime`と照合してフレームを取得。
- 24fps等では実PTSに近いフレームを選択。同一PTSの連続取得は前フレームへ戻して再シーク。
- PTS差、許容差、再試行数、同期残差をレポートに保存。
- Easy × Overallの256サンプル、採点関数、既存サンプル計画は変更していません。

## 適用範囲と制約

- 512 / 1,024のシーン均等方式はManual × Overallの標準16シーンに適用。
- Manual × Customは現段階では指定時間内の均等サンプリング。シーン別配分は次段階。
- 出力PTS索引はAVC/H.264 MP4向け。V78 parserの制約（MP4 edit list、128MiB上限等）に合わない場合は30fps CFR照合へ限定、または未検証として記録。
- 内蔵マスター以外の基準動画はPTS照合を保証しません。
- 画素比較はCanvas RGB 8bitのまま。RAW YUV、標準SSIM/MS-SSIMを追加した版ではありません。
- 1,024点は負荷が高くなります。まず512点から試してください。

## 検証

- V84 Manual Precision：15/15 PASS
- V83読み込みボタン回帰：6/6 PASS
- JavaScript 27ブロック構文検査、CSS 18ブロック解析、HTML ID重複なし。
- 同梱マスターと実際の24fps AVCテストMP4をV78 parserで検査。

実ブラウザーrVFC/Canvas E2E、HTTPS実機試験、Canva／Clipchamp実出力検証は未実施です。コード・MP4 parserのテスト合格は、実環境での精度向上を証明するものではありません。

ZIPには実装記録・ロードマップ・回帰テスト・検証JSON・24fpsテスト用MP4を含めています。展開したファイル一式をGitHub Pagesの公開ルートへ配置してください。
