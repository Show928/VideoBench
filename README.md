# Video Export Benchmark Lab (VEBL)

**公開版：Phase 23 — V64連続時間解析統合版**

## 起動

- GitHub Pages: https://show928.github.io/VideoBench/
- アプリ本体: [index.html](./index.html)
- Phase 23の検証資料: [docs/phase23/](./docs/phase23/)

GitHub Pagesは `main` ブランチのリポジトリルートにある `index.html` を公開対象とする構成を前提にしています。リポジトリのPages設定で公開元が `main / (root)` になっていることを確認してください。

## 公式テスト素材

- [VEBL Universal Test Master 1080p30 SDR v2](./VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4)
- 1920×1080 / 30fps / 110秒 / H.264 / BT.709
- サイズ: 23,192,943 bytes
- SHA-256: `6dadb504ff3886050e5b9a4f8c1c308608b62a61f47e5a5625804ece238eed37`

マスター動画はEasy Overall・Manual Customの受入テストに必要なため、リポジトリのルートに保持しています。

## 現在の実装範囲

Phase 23ではV64連続時間解析をスタンドアロン測定ランナーへ統合しています。V64は補助診断であり、加重総合スコアへ加算しません。検証資料に記録された短尺ブラウザ試験は48/54フレーム（88.89%）で、取りこぼしを検出した「一部完了」です。標準マスターを使ったEasy Overall 256サンプル・7シーンの受入試験、およびManual Customの新旧比較は未完了です。

その他、HTTPS/localhostでのIndexedDB永続化、V67〜V90の全診断を測定ランナーへ統合する作業、外部ネイティブ指標の実行、旧エンジン撤去は引き続き未完了です。

## 設計・保守資料

- [ファイル選択UIの構造整理・実装案](./docs/ファイル選択UI整理・実装案.md): 共通label/input方式を実装反映済み。ファイル選択UI単体のChromium／Firefox／WebKit回帰54/54 PASS（[Run #47](https://github.com/Show928/VideoBench/actions/runs/48792018199)）。相対比較のN/A表示修正を含む全回帰は55/55 PASS（[Run #48](https://github.com/Show928/VideoBench/actions/runs/48934974028)）。最新mainのPages build/deployは[Run #166](https://github.com/Show928/VideoBench/actions/runs/48934972602)でsuccess。公開ページの画面受入・実機ブラウザー確認は未完了。
- [開発運用方針](./docs/開発運用方針.md): main直接更新、テスト、受入管理のルール。

## リポジトリ構成

- `index.html`: 現行のPhase 23公開アプリ
- `VEBL_Universal_Test_Master_1080p30_SDR_v2.mp4`: 公式比較用マスター
- `docs/`: 設計仕様、受入条件、変更履歴、検証資料
- `docs/phase23/`: Phase 23の監査・検証・進捗資料
- `ゴミ箱/`: 旧トップHTML、旧バージョンの検証資料、過去測定レポートの退避先（誤削除防止のため保持）

**注意:** Phase 23は実機検証用の候補版です。上記の未完了項目が合格するまで、V94との完全な測定同等性が確立した最終版とは扱いません。
