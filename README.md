# Video Export Benchmark Lab (VEBL) — V85

GitHub Pages公開用パッケージです。ZIPを展開し、**展開直下のファイル一式をGitHubリポジトリの公開ルートへ配置**してください。`index.html`と`VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`は同じ階層に置きます。

## V85：マニュアル同期校正

- Manual × Overallに複数アンカーによる自動同期校正を追加。初期設定は自動校正。
- 自動校正値に対するユーザー微調整と、完全手動オフセットを選択可能。
- 出力動画の実際の提示`mediaTime`を基準に、アンカー別オフセットを算出。
- 出力側の実フレーム間隔を推定し、24fpsなどのフレーム量子化を考慮。
- アンカーごとの残差を用いて、一定オフセットと時間ドリフトを区別。
- ドリフト・アンカー不足・視覚一致不足・残差超過では自動補正を停止。ユーザー指定オフセットを維持し、判定理由を記録。
- レポートにオフセット、ドリフトppm、全区間ドリフト幅、p95残差、アンカー別IN/OUT・残差を保存。
- V84の512 / 1,024サンプル・AVC PTSフレーム取得、V83の動画選択修正、Easy × Overallの256サンプルを維持。

## 適用範囲と制約

- 自動同期校正は、内蔵マスターのSHA-256・サイズ・尺が一致したManual × Overallでのみ実行。
- 探索範囲は各アンカー±0.5秒。これを超えるずれは手動オフセットを使用。
- 現在の視覚アンカーは内蔵マスターの動きシーン用。別の基準動画へ汎用化したものではありません。
- 速度差、VFR、区間編集をワープ補正しません。検出時は固定オフセット自動補正を停止します。
- 画素評価はCanvas RGB 8bitのまま。標準SSIM/MS-SSIM・RAW YUV/GBRはまだ追加していません。

## 実装・検証ファイル

- `実装記録_V85.md`
- `改善ロードマップ_V85.md`
- `VEBL_V85_検証結果.json`
- `VEBL_V85_SyncCalibration_Test.cjs` / `.json`
- `VEBL_V85_Static_Validation.json`
- `VEBL_V84_ManualPrecision_Test.cjs` / `.json`
- `VEBL_V83_LoadButton_Regression_Test.cjs` / `.json`
- `VEBL_V84_24fps_AVC_Test_Fixture.mp4`

## テスト再実行

Node.js 22以降で展開したディレクトリから実行します。

```bash
node VEBL_V85_SyncCalibration_Test.cjs
node VEBL_V84_ManualPrecision_Test.cjs
node VEBL_V83_LoadButton_Regression_Test.cjs
```

V85同期校正テスト9/9、V84 Manual回帰15/15、V83読み込みボタン回帰6/6 PASS。JavaScript 27ブロック、CSS 18ブロック、HTML ID重複なし。

**実ブラウザーのrVFC/Canvas E2E・HTTPSの実動画同期校正・Canva/Clipchamp実出力は未実施です。** 合成テストはロジックの安全性を確認するもので、実動画の知覚精度向上を証明するものではありません。

## GitHub Pagesへの配置

1. ZIPを展開。
2. 展開直下の全ファイルを`Show928/VideoBench`の公開ルートへ配置。
3. GitHub Settings → Pagesで公開branchと`/(root)`を確認。
4. HTTPS公開URLからManual × Overallを実行し、同期校正結果と残差を検証。