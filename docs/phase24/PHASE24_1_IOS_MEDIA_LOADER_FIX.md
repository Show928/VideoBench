# Phase 24.1 — iPad / WebKit動画読み込み修正

## 診断ログから判明したこと
2026-12-07のiPad（Chrome for iOS / WebKit）診断では、公式MP4の取得はHTTP 200、3.31秒、Content-LengthとBlobサイズ一致、SHA-256一致で完了した。一方、メディア要素のメタデータ段階がタイムアウトした。つまり、今回のログではHTTP配信やファイル同一性ではなく、BlobをHTMLMediaElementへ割り当てた後の読み込みが失敗点。

また、旧Phase24のマスターローダーから別script内のローカル関数 `v82Wait` を呼び出していたため、通信リトライ分岐へ入った場合に `Can't find variable: v82Wait` で停止するスコープ不具合があった。メディア読み込み失敗と通信失敗も同じcatchで処理され、デコード障害時にマスターの再ダウンロードを試みる構造だった。

## 修正内容
- マスターローダー自身が持つ `waitForRetry` を追加し、別scriptのIIFE内関数に依存しないよう変更。
- HTTP / Blob転送の一時的なネットワーク障害だけ再試行。サイズ不一致などの検証失敗とメディアデコード失敗は、不要な再取得をせず個別に記録。
- iPad / iPhone系WebKitでの最初のメディアロードに、Blobを `HTMLMediaElement.srcObject` へ直接割り当てる経路を追加。失敗した場合は既存のObject URL方式へフォールバック。
- リトライ・解除時に `srcObject` と `src` を明示的に解除。
- `loadstart`、`durationchange`、`suspend`、`emptied`、`loadedmetadata`、エラー、readyState / networkState / MediaErrorを記録。
- Phase24診断JSONが `reference` / `export` ロールのイベントを含むよう修正。従来は `reference` イベントがフィルター対象外で、動画要素側の失敗情報がJSONから欠落していた。
- マスターエラー診断にメディアスナップショットを追加。

## 保護した仕様
- 公式マスターのサイズとSHA-256照合は変更していない。
- Easy / Overallの256サンプル、16シーン、採点式・重み・スコア計算は変更していない。
- 外部送信や計測データの自動アップロードは追加していない。

## 静的検証
- インラインJavaScript 89本の構文解析：PASS。
- 診断ロール収集、srcObject経路、srcObject解除、メディア失敗時の再取得防止、通信のみの再試行、ローカル再試行待機関数、マスターSHA・Easy Overall設定保持を確認。
- 実際のiPad / WebKit上での修正後の再生・初回ロードは未検証。ユーザー端末での再確認が必要。
