# ベンチマーク結果

このフォルダーに VideoBench のベンチマーク結果を保存します。

## 保存ルール

- 実行ごとに結果ファイルを分けて保存する
- ファイル名は `YYYY-MM-DD_device-browser_test-name` など、日付と実行環境が分かる形式にする
- 結果には可能な範囲で、端末・OS・ブラウザー・VideoBench のバージョン・測定条件を記録する
- 元動画や個人情報など、結果の確認に不要なデータは含めない

## ファイル形式

JSON、CSV、Markdown など、測定内容を再確認できる形式を使用してください。

この README は保存先を示すための案内です。ベンチマーク結果そのものはまだ登録されていません。


## Canva / Weilo 書き出しスコア比較（2026-12-08）

アップロードされたCanvaResult.zipとWeiloResult.zipから、VEBL V68 / `standalone-score-v1` の実測スコアを抽出し、総合スコアと6部門の横棒グラフを作成しました。

- [比較グラフ（HTML）](canva-weilo-score-comparison-2026-12-08.html)
- [比較グラフ（SVG）](canva-weilo-score-comparison-2026-12-08.svg)
- [抽出データ（JSON）](canva-weilo-score-comparison-2026-12-08.json)

総合スコアはCanva **99.19点**、Weilo **99.37点**（Weiloが **0.18点**高い）です。基準素材SHA-256、採点モデル、256サンプルの計画は一致。一方、実出力のcodec profile・pixel format・実測bitrateがレポートにないため、エンコード条件の完全一致を確認した比較ではありません。両レポートのsoftware欄は「自作ソフト」のため、Canva／Weiloの表示名はアップロードされたZIP名に基づいています。補助のV64連続時間分析は両方ともpartialであり、総合スコアのグラフとは分けています。
