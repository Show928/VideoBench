# ベンチマーク結果

このフォルダーに VideoBench のベンチマーク結果を保存します。

## 保存ルール

- 実行ごとに結果ファイルを分けて保存する
- ファイル名は `YYYY-MM-DD_device-browser_test-name` など、日付と実行環境が分かる形式にする
- 結果には可能な範囲で、端末・OS・ブラウザー・VideoBench のバージョン・測定条件を記録する
- 元動画や個人情報など、結果の確認に不要なデータは含めない

## ファイル形式

JSON、CSV、Markdown など、測定内容を再確認できる形式を使用してください。

このフォルダーには、抽出した比較JSONと確認用のHTML/SVGを保存しています。測定ZIPは含みません。UIには実測値を参考ベンチマークとして内蔵しています。


## Canva / Weilo 書き出しスコア比較（2026-12-08）

アップロードされたCanvaResult.zipとWeiloResult.zipから、VEBL V68 / `standalone-score-v1` の実測スコアを抽出し、総合スコアと6部門の横棒グラフを作成しました。

- [比較グラフ（HTML）](canva-weilo-score-comparison-2026-12-08.html)
- [比較グラフ（SVG）](canva-weilo-score-comparison-2026-12-08.svg)
- [抽出データ（JSON）](canva-weilo-score-comparison-2026-12-08.json)

総合スコアはCanva **99.19点**、Weilo **99.37点**（Weiloが **0.18点**高い）です。基準素材SHA-256、採点モデル、256サンプルの計画は一致。一方、実出力のcodec profile・pixel format・実測bitrateがレポートにないため、エンコード条件の完全一致を確認した比較ではありません。両レポートのsoftware欄は「自作ソフト」のため、Canva／Weiloの表示名はアップロードされたZIP名に基づいています。補助のV64連続時間分析は両方ともpartialであり、総合スコアのグラフとは分けています。


## GUIでの表示ルール

- Canva / Weilo の総合・部門別スコアは、ZIP内の `report.json` 等から抽出した実測値です。
- ラベルのCanva / WeiloはアップロードZIPのファイル名由来です。各レポートの `software` 欄は「自作ソフト」です。
- 2件はVEBL V68 / `standalone-score-v1` です。現行GUIの採点モデルとは別なので、現行の測定結果と同一グラフに混在させません。
- 実際の出力codec profile・pixel format・bitrateが未記録のため、比較は参考値として表示し、同条件比較・順位判定には使いません。
- 現行モデルと測定条件・出力ストリームが確認できる実測レポートが登録された場合は、既存の厳密な同条件チャートを優先します。
