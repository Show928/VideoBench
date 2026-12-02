# Video Export Benchmark Lab (VEBL) — V84

GitHub Pages公開用パッケージです。ZIPを展開し、**展開直下のファイル一式をGitHubリポジトリの公開ルートへ配置**してください。`index.html`と`VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`は同じ階層に置きます。

## V84：マニュアル測定精度の第1段階

- マニュアル × 総合に512点（32点/scene）・1,024点（64点/scene）を追加。
- 各シーン内の隣接フレームペアを均等配置。256 / 512 / 1,024のサンプル計画は同じ入力条件で決定的に再生成できます。
- マニュアル × 総合で、基準動画が内蔵マスターとSHA-256一致する場合、基準側の提示フレームを30fpsの期待PTSと照合。
- 書き出しがAVC/H.264 MP4の場合、V78 MP4 parserからcomposition PTSを構築し、`requestVideoFrameCallback.mediaTime`を実PTSと照合してサンプルを取得。
- 出力が24fpsなど基準と異なるフレームレートでも、実PTSに最も近いフレームを選択。複数サンプルが同じ出力PTSを参照する際は、1フレーム前へ再シークして提示コールバックを取り直す。
- PTS差、許容差、再試行数、同期残差を測定レポートへ保存。
- Easy × Overallの256サンプル、採点関数、既存サンプル計画は変更していません。

## 適用範囲と制約

- 512 / 1,024のシーン均等・隣接ペア方式はマニュアル × 総合の標準16シーン測定に適用されます。
- マニュアル × カスタムでは指定時間範囲に対する均等サンプリングです。カスタムのシーン別配分機能は今後の段階です。
- 出力PTS索引はAVC/H.264 MP4に対応。現行V78 parserの制約（MP4 edit list、ファイルサイズ上限128MiB、AVC sample entry）に合わない場合は、30fps CFRの提示フレーム照合へ限定するか、測定時に検証未完了を記録します。
- 内蔵マスター以外の基準動画は現段階ではPTS照合を保証しません。従来のseek取得を使う場合はレポートで「未検証」と表示します。
- 画素値の比較経路はCanvas RGB 8bitのままです。V84は時間位置・フレーム対応付けとサンプル密度を改善するもので、RAW YUV比較・標準SSIM/MS-SSIMを実装したものではありません。
- 1,024点は処理負荷が高くなります。まず512点で計測時間と端末負荷を確認してください。

## 実装・検証ファイル

- `実装記録_V84.md`
- `改善ロードマップ_V84.md`
- `VEBL_V84_検証結果.json`
- `VEBL_V84_ManualPrecision_Test.cjs` / `.json`
- `VEBL_V84_Static_Validation.json`
- `VEBL_V84_RealMP4_Parser_Validation.json`
- `VEBL_V84_24fps_AVC_Test_Fixture.mp4`（PTS索引・同一PTS再選択の検証用8秒動画）
- `VEBL_V83_LoadButton_Regression_Test.cjs` / `.json`

## テストの再実行

Node.js 22以降でZIPを展開したディレクトリから実行します。

```bash
node VEBL_V84_ManualPrecision_Test.cjs
node VEBL_V83_LoadButton_Regression_Test.cjs
```

V84ロジックテストは15/15 PASS、V83読み込みボタン回帰テストは6/6 PASSです。実ブラウザーのファイルピッカー・rVFC E2E、GitHub Pages HTTPS実機試験、Canva／Clipchampの実出力検証は未実施です。

## GitHub Pagesへの配置

1. ZIPを展開します。
2. 展開直下のファイル一式を `Show928/VideoBench` の公開ルートへ配置します。
3. GitHub Settings → Pagesで公開branchと`/(root)`を設定します。
4. HTTPS公開URLからアクセスし、動画の読み込みとManual測定を確認してください。