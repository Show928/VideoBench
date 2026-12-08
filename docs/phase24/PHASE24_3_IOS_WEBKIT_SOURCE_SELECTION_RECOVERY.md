# Phase 24.3 — iOS WebKit media source-selection recovery

> **履歴上の記録。** 当初の「2×2 CSS px・低opacityのメディア面」方式は廃止済み。現行実装は実寸の可視プレビューを使用する（可視プレビュー化: `593b6fc9b6fe1f1202571409896ae08ef21b78dd`、旧2px CSSの整理: `cacbf4dfaf44dce96c0f904d08b8587d7af75d16`）。

## 診断の起点

2026-12-07の診断では、基準MP4の取得・SHA-256照合は成功した一方、Object URLとBlob `srcObject` の2経路が `loadstart` / `loadedmetadata` より前にタイムアウトし、`readyState=0` / `networkState=0` のままだった。これは配信やファイル同一性の失敗ではなく、メディアソース選択段階の問題を示す。コーデック非対応を確定する証拠ではない。

## 当初の対応と置き換え

- Chrome for iOS (`CriOS`) / Firefox for iOS (`FxiOS`) を含めてApple mobile WebKitを判定する。
- 初期実装では動画要素を2×2 pxの低opacity surfaceとして表示していた。
- この方式は、実寸の可視インラインプレビュー方式に置き換えた。reference/export別のプレビュー領域へvideo要素を移し、`display:block`、幅100%、opacity 1、visibility visibleとする。
- 自動再生は要求しない（`autoplay=false`）。ミュート・inline条件で読み込み、referenceは操作コントロールなし、exportはコントロールあり。先頭フレームをCanvasで確認後にpauseする。
- 旧 `vebl-media-engine-surface` 2px CSSと、それに対応する旧クラス・インラインスタイル解除処理は整理済み。

## 現行のソース選択フロー

Apple mobile WebKitでは、既存の限定された3経路を使用する。

1. Object URLを割り当てて `load()` を呼ぶ。
2. Blob `srcObject` を使う代替経路。選択状態が空のままなら300 ms後に限定再試行する。
3. 基準マスターについて、取得サイズとSHA-256が検証済みの場合に限り、同一originのHTTPS URLを最後の代替経路として使用する。

比較動画には、検証済みマスターURLのフォールバックを適用しない。動画のsource selection、metadata、first-frame/decodeは別々に記録する。新しいファイル選択が始まった場合は前の試行をキャンセルし、古い試行を現行選択として採用しない。

## 保護対象

- 公式マスターのサイズとSHA-256照合。
- Easy / Overallの256サンプル、16シーン、採点式・重み・計算。
- 測定開始時のfail-closed readiness gate。
- ローカル診断とユーザー操作による保存。自動アップロードは行わない。

## 検証境界

静的コード整理と構文検査は実施できるが、可視プレビューへの移行だけで実機のソース選択成功が証明されるわけではない。iPadOS Safari / Chrome for iOSで、ビルドcommit、`media-surface-promoted-to-visible-player`、最終bounding rect、`loadstart`、`loadedmetadata`、`first-frame-ready`を再採取する。referenceとexportを独立に確認し、実機検証が完了するまでPhase 24.6は未完了とする。
