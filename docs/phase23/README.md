# VEBL Phase 23 — 検証資料

現在の公開アプリはリポジトリルートの [index.html](../../index.html) です。

GitHub Pages（`main / (root)` 公開設定時）: https://show928.github.io/VideoBench/

## 実装内容

- Easy × OverallへV64連続時間解析を統合
- `requestVideoFrameCallback` によるブラウザ提示フレーム取得
- 160×90 Rec.709輝度解析
- 欠落フレーム、連続性ギャップ、フリーズ候補の記録
- V64のフレーム・シーンCSVおよび結果ZIPへの出力
- V64は補助診断として扱い、加重総合スコアには加算しない

## 検証範囲と未完了項目

Phase 23の短尺Chromium試験では48/54フレーム（88.89%）を取得し、フレーム欠落を検出して「一部完了」と判定しました。全フレーム取得を保証する結果ではありません。

公式マスター（23,192,943 bytes、SHA-256 `6dadb504ff3886050e5b9a4f8c1c308608b62a61f47e5a5625804ece238eed37`）を用いたEasy Overall 256サンプル・7シーンの受入試験、Manual Customの新旧比較、HTTPS/localhostでのIndexedDB永続化、V67〜V90の全ランナー統合、ネイティブ外部指標、旧エンジン撤去は未完了です。

この版は実機検証用候補であり、完全なV94同等性の最終リリースではありません。
