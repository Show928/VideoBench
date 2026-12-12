# ファイル選択UIの構造整理・実装案

- 作成日: 2026-12-09
- 対象: `Show928/VideoBench`
- 対象画面: 最初のファイル読み込み画面（基準動画・書き出し動画）
- 状態: **共通ファイル選択UIをmainへ実装反映済み。自動回帰54/54 PASS、GitHub Pages build/deploy成功（Run #164）。公開ページの表示受入・実機確認は未完了**
- 開発反映方針: `docs/開発運用方針.md` に従い、実装時は `main` へ直接反映する。作業ブランチ・PRは作らない。

## 1. 目的

現在のボタンの色・形・大きさ・配置・カードの余白を変えず、ファイル選択処理のDOMとCSSを単純化する。

目標は次のとおり。

1. 画面に見える選択コントロールを通常のHTMLフローに置く。
2. 透明なファイル入力を大きなボタンと同じ座標へ重ねる方式を廃止する。
3. 基準動画と書き出し動画で、共通のHTML/CSSパターンを使う。
4. ファイル選択後の既存読み込みAPI・進捗表示・診断ログ・iOS向け動画読み込み補助は維持する。
5. キーボード、スクリーンリーダー、タッチ操作に対応する。

この作業では、動画デコード・分析エンジン・採点計算・比較条件・JSON/CSV出力は変更しない。

## 2. 改修前のコード構造（2026-12-11の実装前調査記録）

> この節はファイル選択UIを変更する前の構造を記録したもの。現在のDOM/CSS/JavaScriptを説明する節ではない。現行実装と検証結果は第10節以降を正とする。

### 2.1 書き出し動画

現行HTMLは `#veblSelectExportVideo` が表示ボタン、`#exportFile` が実際のファイル入力で、両者を `.vebl-export-picker-anchor` が囲んでいる。

- HTML: [index.html L901-L905](../index.html#L901-L905)
- 初期CSS: [index.html L177-L224](../index.html#L177-L224)
- 二画面レイアウト向けCSS: [index.html L2927-L2945](../index.html#L2927-L2945)

初期CSSでは、ラッパーを `position:relative` にし、ファイル入力を `position:absolute; inset:0` でボタンと同じ幅・高さへ配置している。入力は `opacity:0`、`pointer-events:none`、高い `z-index` に設定されている。

したがって、透明な入力が画面全体に固定されているわけではない。一方で、**表示ボタンと同じ矩形に透明なファイル入力レイヤーを別途作る構成**であり、通常のフォーム部品の流れからは外れている。

さらに、二画面UI用のCSSにも同様の絶対配置ルールが重複している。これは後述するDOM移動後も入力レイヤーの位置を維持するための上書きである。

### 2.2 ファイル選択を開くJavaScript

書き出し動画側では、[index.html L14816-L14854](../index.html#L14816-L14854) で表示ボタンの `onclick` を直接設定し、クリック時に次の順でファイル選択を起動している。

1. `input.value` を空にする。
2. ボタンと透明入力の画面座標・寸法を取得し、重なり具合を診断ログへ記録する。
3. `input.showPicker()` が使えれば呼び出す。
4. 失敗・非対応時は `input.click()` を呼び出す。

この処理はユーザー操作の同期イベント内で起動する必要があるため、非同期処理を挟まないようにしている。選択後は `#exportFile` の `change` でファイル種別を確認し、`api.inputs.loadExport(file)` へ渡す。選択後に `input.value='' ` とする処理もあり、同じファイルを再選択できるようにしている。

### 2.3 基準動画の手動選択

基準動画の手動選択は別方式になっている。

- HTML: [index.html L10954-L10963](../index.html#L10954-L10963)
- 起動処理: [index.html L11440-L11447](../index.html#L11440-L11447)

`#veblSelectUniversalMaster` は通常のボタン、`#veblMasterFileInput` は `hidden` 属性付きの入力である。ボタンのクリックイベントから `showPicker()`、フォールバックとして `fileInput.click()` を実行し、`change` で `selectMasterFile(file)` を呼び出す。

補足：初期HTMLの `#sourceFile`（[index.html L903](../index.html#L903)）は、内蔵基準動画の内部互換用として置かれた `disabled` の入力であり、ユーザーが手動選択に使うコントロールではない。今回共通化する対象は、手動フォールバックの `#veblMasterFileInput` と、書き出し動画の `#exportFile` の2つとする。`#sourceFile` の内部参照・互換性は別途確認なしに変更しない。

つまり、二つの選択UIは次のように不統一である。

| 項目 | 書き出し動画 | 基準動画の手動選択 |
|---|---|---|
| 表示要素 | button | button |
| 実入力 | 同じ領域に重ねた透明input | `hidden` input |
| 起動方法 | `showPicker()` → `click()` | `showPicker()` → `click()` |
| 入力の配置 | 全面サイズのabsolute | 非表示 |
| 選択後 | `change` → `loadExport` | `change` → `selectMasterFile` |

### 2.4 DOMの移動

[ index.html L14561-L14580 ](../index.html#L14561-L14580) の `makeInputPane()` は、初期HTMLの `#tab-compare > .grid2` を新しく作った `#veblVideoInputPane` へ移し、元の `#tab-compare` を非表示にする。

そのため、初期HTMLの親を前提にした `#tab-compare ...` のCSSだけでは、最終画面の配置を説明できない。現行CSSには、移動後の `#veblVideoInputPane` を対象にする追加ルールも存在する。

なお、iOS/WebKit向けの動画プレビュー内にある「タップして動画の読み込みを開始」は、選択済み動画のデコード・読み込みを始めるための別操作である。[index.html L4890-L4935](../index.html#L4890-L4935)。ファイル選択ボタンとは役割が異なるため、今回の整理では維持する。

## 3. 推奨する構造

### 3.1 共通HTMLパターン

透明な入力をボタン全面へ重ねず、**ファイル入力と、それに関連付けたlabelを並べる**。

書き出し動画の例:

```html
<div class="vebl-file-picker vebl-file-picker--export">
  <input
    class="vebl-file-picker__input"
    id="exportFile"
    type="file"
    accept="video/*,.mp4,.mov,.m4v,.webm,.mkv,.mts,.m2ts"
    aria-describedby="veblExportLoadStatus"
  >
  <label
    class="vebl-file-picker__trigger"
    id="veblSelectExportVideo"
    for="exportFile"
  >比較動画を読み込む</label>
</div>
```

基準動画の手動選択も同じ構造にする。

```html
<div class="vebl-file-picker vebl-file-picker--master">
  <input
    class="vebl-file-picker__input"
    id="veblMasterFileInput"
    type="file"
    accept="video/mp4,.mp4"
    aria-describedby="veblSourceLoadBadge"
  >
  <label
    class="vebl-file-picker__trigger"
    id="veblSelectUniversalMaster"
    for="veblMasterFileInput"
  >基準動画を読み込む</label>
</div>
```

既存のIDは維持する。既存の読み込み処理・状態更新・診断処理から参照されるIDを変えないことで、変更範囲を抑える。

### 3.2 共通CSSの考え方

- `.vebl-file-picker` と `.vebl-file-picker__trigger` を通常のHTMLフローに置く。
- `label` を現在のボタンと同じ幅・高さ・角丸・色・文字ウェイトで描画する。
- `input` はアクセシビリティを保つためフォーカス可能なまま視覚的に隠す。画面上のボタンと同じ大きさにはしない。
- 入力は1px程度にクリップし、透明な全面レイヤーとして使わない。
- 入力にフォーカスが当たったときは、隣接するlabelへフォーカスリングを表示する。
- 入力が `disabled` のときは、隣接labelも無効状態に見せる。

CSSの概念例:

```css
.vebl-file-picker {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
}

.vebl-file-picker__input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.vebl-file-picker__trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 42px;
  box-sizing: border-box;
  cursor: pointer;
}

.vebl-file-picker__input:focus-visible
  + .vebl-file-picker__trigger {
  outline: 3px solid rgba(15, 104, 104, .28);
  outline-offset: 2px;
}

.vebl-file-picker__input:disabled
  + .vebl-file-picker__trigger {
  opacity: .48;
  cursor: not-allowed;
  pointer-events: none;
}
```

ここでの `position:absolute` は、1pxの入力を視覚的に隠すためだけに使う。**ボタンと同じ矩形の透明レイヤーを作ったり、ボタンの位置を入力側に合わせたりはしない。** 見えるlabelは通常フローに残る。

マスターは現在のティール系、書き出し側は現在のアンバー系を維持する。具体的な色・高さ・余白は既存の実機スクリーンショットまたはcomputed styleを基準に調整し、CSSの後勝ちルールを減らす。

## 4. JavaScriptの整理

### 4.1 ファイル選択画面の起動

labelの `for` とinputの `id` による標準動作に任せる。

- `#veblSelectExportVideo.onclick` からの `showPicker()`／`input.click()` 呼び出しを削除する。
- `#veblSelectUniversalMaster` のクリックから `showPicker()`／`fileInput.click()` を呼ぶ処理を削除する。
- `change` イベントをファイル受け渡しの唯一の入口として維持する。
- 診断ログは、実際のinputの `click`・`cancel`・`change` と選択ファイル情報から記録する。ボタンと入力の座標一致を前提にしたログは廃止する。

ファイル選択ダイアログを開くためのJS起動処理をなくすことで、ユーザー操作の同期性を独自に管理する箇所を減らす。labelの標準アクティベーションが各対象ブラウザーで機能することは、実機試験で必ず確認する。

### 4.2 選択後の処理は維持

次の処理は変更対象にしない。

- `#exportFile` の `change`、形式チェック、`api.inputs.loadExport(file)`。
- `#veblMasterFileInput` の `change`、`selectMasterFile(file)`。
- 選択後に `input.value=''` とする同一ファイル再選択対応。
- 読み込み進捗、エラー表示、診断ログ。
- 動画メタデータ受信と読み込み状態の更新。
- iOS/WebKit向けプレビューと、ユーザー操作での動画デコード開始。

### 4.3 ロック状態

現行の `setControlsLocked()` は、ファイル入力と表示ボタンの両方を `disabled` にしている。label自体にはネイティブの `disabled` がないため、共通化後は実入力だけを無効化する。

- `#exportFile` と `#veblMasterFileInput` をロック対象にする。
- labelの見た目は `input:disabled + label` で連動させる。
- ロック解除時は、変更前のinputのdisabled状態を正しく復元する。

## 5. DOM移動・ステータス表示の扱い

`makeInputPane()` による二画面UIの構成変更は、今回いきなり廃止しない。まずはファイル選択部品だけを共通化し、画面遷移への影響を限定する。

ただし、動的要素の挿入先はボタン個体ではなく共通ラッパーに統一する。

- `veblExportLoadBadge` は書き出し側の `.vebl-file-picker` の直後に置く。
- `veblSourceLoadBadge` は基準側の `.vebl-file-picker` の直後に置く。
- iOS/WebKit向けプレビューは、既存の読み込み状態表示の後ろに置く。
- `insertAdjacentElement()` の対象をlabelへ直接依存させない。

この整理により、ボタンの種類や内部inputの配置を変更しても、進捗・プレビューの挿入位置が崩れにくくなる。

## 6. 段階的な実装順序

1. [x] **比較基準を記録する**：改修前コミット `027a7c1^` のHTMLを固定し、Chromiumでデスクトップ／スマートフォン幅のスクリーンショットをCI artifactへ保存。
2. [x] **共通部品を追加する**：共通ラッパー、視覚的に隠すinput、labelトリガー、フォーカス・disabledスタイルを追加。
3. [x] **書き出し動画を切り替える**：HTML、絶対配置CSS、ボタンの `onclick`、座標一致診断を整理。change以降の読み込み処理は維持。
4. [x] **基準動画の手動選択を切り替える**：hidden inputとボタン起動処理を共通label方式に変更。内蔵マスターの自動取得・検証処理は変更しない。
5. [x] **動的DOMの参照先を変更する**：バッジ・プレビューの挿入先を共通ラッパーに変更。二画面レイアウトのDOM移動は維持。
6. [x] **重複CSSを削除する**：全面absolute指定を削除し、共通部品のクラスへ集約。
7. [x] **自動回帰テスト**：Node.js標準test runner・GitHub Actionsで51/51 PASS（2026-12-11）。
8. [x] **Chromium外観・操作回帰**：旧版と現行版の寸法・主要computed styleを比較し、両labelからfile chooserが開くこと、exportで同一ファイルを再選択できることを確認（Run #43）。
9. [x] **Firefox／WebKit操作回帰**：両エンジンで2つのlabelのfile chooser起動、exportの同一ファイル再選択を確認（Run #46）。総合53/53 PASS。
10. [x] **キーボード操作回帰**：Chromium／Firefox／WebKitでTab移動後のフォーカスリング、Spaceキーによる両picker起動、exportの同一ファイル再選択を確認（Run #47）。総合54/54 PASS。
11. [x] **GitHub Pages build/deploy**：main SHA `c591263fe13387ec0d7f668781994ca854bed0f5` を対象とするPages Run #164でJekyll build／artifact upload／Deploy to GitHub Pagesがすべて成功。
12. [ ] **公開ページ表示受入**：`https://show928.github.io/VideoBench/` を実ブラウザーで取得し、最新UIの表示とpicker操作を確認する。今回の実行環境からはURLへ接続できず、表示受入は未判定。
13. [ ] **実機受入確認**：Windows/macOSの各ブラウザー、iPhone/iPad Safari、Android Chromeでネイティブファイル選択・キャンセル・再選択・キーボード操作を確認する。

## 7. 回帰・受入テスト

### ソース・ロジック自動テスト

- 2つのファイル入力それぞれに対応するlabelが1つだけ存在し、`for` と `id` が一致する。
- ボタン全面を覆う `position:absolute; inset:0; width:100%; height:100%` の透明inputルールが残っていない。
- ファイル選択起動用の `showPicker()`／`input.click()` が表示ボタンのclickハンドラーに残っていない。
- export/masterそれぞれの `change` 処理が1回だけ登録される。
- 選択後の値クリアにより、同じファイルを続けて再選択できる。
- キャンセルでは既存ファイルや読み込み状態を誤って消さない。
- 読み込み中のロック・解除がinputと見た目のlabelに同期する。
- 二画面UIへのDOM移動後も、ラッパー・進捗・プレビューが正しい順序で表示される。
- 読み込みAPI・診断イベント・形式チェックが従来どおり呼ばれる。

### Chromiumブラウザー自動テスト

- `tests/file-picker-browser.test.cjs` で、改修直前の `027a7c1^` と現行 `main` を同一のChromium環境で比較する。
- 画面幅はデスクトップ 1440×900、スマートフォン幅 390×844。後者はデスクトップChromiumのviewport emulationであり、実機スマートフォンではない。
- ティール／アンバー各labelの位置・幅・高さ・カード位置を比較し、幾何差は1 CSS px以内、色・文字・余白・枠線・角丸などのcomputed styleは一致することを検査する。
- 2つのlabelをクリックし、Playwrightのfile chooserイベントが発生することを確認する。export側は同一のテスト用MP4 fixtureを2回選び、changeイベントが2回発生して入力値が都度クリアされることを検査する。
- 旧版・現行版のデスクトップ／スマートフォン幅スクリーンショットをCI artifactに保存する。
- GitHub Actions Run #43（2026-12-11）：**52/52 PASS、失敗0、キャンセル0、スキップ0**。
- 比較時は両版の内蔵マスター取得を同じ404状態に固定し、手動選択フォールバック表示後に測定する。読み込み状態のタイミング差を外観差として誤検出しないためのテスト条件である。
- この試験はChromium上のアプリDOMとfile chooser連携の自動検査であり、実OSのピッカーUI、実ファイルの動画デコード、Safari/Firefox、実機タッチ操作を保証しない。

### 実機マトリクス

| 環境 | 必須確認 |
|---|---|
| Windows / Chrome | クリック、キーボード、再選択、キャンセル |
| Windows / Firefox | label起動、形式チェック、進捗表示 |
| macOS / Safari | native picker、フォーカスリング |
| iPhone / iOS Safari | labelからpickerが開く、選択・キャンセル、同一ファイル再選択 |
| iPad / iPadOS Safari | 横・縦向き、タッチ操作、DOM移動後のレイアウト |
| Android / Chrome | picker起動、戻る・キャンセル、再選択 |

特にiOS/iPadOSは、`label for` による標準起動が安定するかを実機で確認する。ここが不合格なら、旧式の全面透明inputへ戻すのではなく、再現条件を特定して最小限の互換対応を追加する。

### 見た目の受入条件

- 基準動画ボタンは現在のティール系デザインを維持。
- 書き出し動画ボタンは現在のアンバー系デザインを維持。
- ボタン幅・高さ・文字・角丸・カード内の位置を変更しない。
- 進捗表示・エラー表示・プレビューの順番と余白を維持。
- ライト／ダーク、デスクトップ／スマートフォンで表示崩れがない。

## 8. 変更しない範囲

- 内蔵基準動画の取得URL、SHA-256検証、内蔵マスターの検証・復元。
- 動画読み込みAPI、デコード方式、シーク、フレーム取得、iOSの動画プレビュー補助。
- 採点エンジン、採点式、サンプル計画、比較ロジック。
- JSON 2.0、CSV、既存レポートの互換性。
- 画面の配色・寸法・文言（現行UIを維持する）。

## 9. 完了条件

次をすべて満たした時点で、この改修を完了とする。

- 共通label/input方式へ統一され、全面透明inputの重ね合わせがない。
- picker起動用の独自 `showPicker()`／`click()` ハンドラーが不要になっている。
- export/masterの既存読み込み処理・診断・状態更新が維持されている。
- 自動回帰テストが成功している。
- PC・iPhone・iPad・Androidで実際のファイル選択が成功している。
- 変更前後のスクリーンショットで見た目が維持されている。
- GitHub Pages配信版で再確認されている。

**設計判断:** まずはファイル選択部品だけを共通化し、二画面UIそのものの再配置や動画読み込みエンジンには手を入れない。画面を見た目そのままに保ちながら、全面absoluteレイヤーと重複CSS・JS起動処理を段階的に削る。

## 10. 実装反映（2026-12-11）

`index.html` に次の変更を反映した。

- 書き出し動画のボタン全面に重ねていた透明inputを廃止し、`#exportFile` と `#veblSelectExportVideo` を `for/id` で関連付けた。
- 基準動画の手動選択も、`#veblMasterFileInput` と `#veblSelectUniversalMaster` の共通label/input方式に統一した。内部互換用の `#sourceFile` は変更していない。
- 表示されるlabelは通常フローに残し、inputだけを1pxにクリップしている。全幅・全高のabsolute overlayは使用しない。
- ボタン色・クラス・文言・配置寸法は既存の `vebl-reference-picker` / `vebl-export-picker` とIDベースのCSSを引き継ぐ。
- ファイル選択画面の起動はlabelの標準関連付けに任せる。ボタン側の `showPicker()` / `input.click()` と座標一致診断は削除した。
- 同一ファイルの再選択に備え、実inputの `click` 時に値をクリアし、`cancel` / `change` を入力要素から記録する。
- 読み込みAPI、ファイル形式検査、進捗・エラー処理、マスターSHA-256検証、iOS/WebKitの動画デコード開始補助は維持した。
- `setControlsLocked()` は実inputを無効化し、隣接labelのdisabled表示はCSSで同期する。
- 進捗バッジとプレビューはボタン個体ではなく共通ラッパーを基準に挿入する。

**初回実装コミット時点では自動テスト・CI・実機検証を未実施だった。** 後続工程でソース回帰とChromium外観・操作回帰を追加し合格した。実機Safari/Firefox/Androidなどのネイティブ受入は別工程として残す。


## 11. 自動回帰検証（2026-12-11）

- `tests/file-picker-ui.test.cjs` を追加し、9項目を自動検査する。
- 検査対象：label/input対応、共通ラッパー、1pxクリップCSS、旧overlay・picker起動JSの撤去、export/masterのclick・cancel・change、同一ファイル再選択、ロック状態、進捗・プレビュー挿入先、ティール／アンバーのスタイル指定。
- GitHub Actionsの実行対象を `node --test tests/*.test.cjs` に拡張し、既存の分析レポート回帰テストも同時に実行する。
- Run #36（2026-12-11）：ソース回帰 **51/51 PASS**。
- Chromium検証は第12節を参照。

**この節の51件はソース・ロジック検査であり、実機合格を意味しない。**


## 12. Chromium外観・ファイル選択回帰検証（2026-12-11）

- `tests/file-picker-browser.test.cjs` を追加し、Playwright + Chromiumで改修前後を比較する。
- 比較基準は実装直前の `027a7c1^`。現行HTMLと同じCI環境・同じChromium・同じviewportで測定する。
- デスクトップ 1440×900 と、スマートフォン幅 390×844 の2条件でスクリーンショットを保存する。
- 基準動画／書き出し動画の各labelについて、位置・サイズ・親カード位置の差が1 CSS px以内であることを確認する。背景色、文字色、フォント、サイズ、ウェイト、line-height、padding、border、角丸も比較する。
- 両labelの操作でPlaywrightのfile chooserイベントが発生することを確認する。書き出し動画側は同一テストファイルを連続2回選択し、`change` イベントが2回発火してinput値がクリアされることを確認する。
- CI Run #43：**52/52 PASS**（失敗0、キャンセル0、スキップ0）。[実行ログ](https://github.com/Show928/VideoBench/actions/runs/48790149145)。
- スクリーンショットartifact：`file-picker-browser-screenshots`。[artifactを開く](https://github.com/Show928/VideoBench/actions/runs/48790149145/artifacts/16524962561)。
- マスター動画取得は両版とも404に固定し、手動選択のフォールバック案内が表示された同じ状態で撮影・測定する。これにより通信タイミング差をレイアウト差と誤判定しない。
- フォントスタックは改修前ボタンの `system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif` に合わせた。

**検証範囲の限界：** 390×844はChromiumのviewport emulationであり、iPhoneそのものではない。Playwright file chooserはアプリからファイル選択へ接続する操作を検査するが、OS固有ピッカーの見た目・操作、実際の動画デコード、Safari/Firefox/Androidの動作は確認していない。

**残作業：** Windows/macOSのブラウザー、iPhone/iPad Safari、Android Chromeの実機確認、ライト／ダークの実機表示、実ファイルの選択・キャンセル・再選択、GitHub Pages公開版の受入確認。


## 13. Firefox／WebKitエンジン追加検証（2026-12-11）

- `tests/file-picker-browser.test.cjs` にFirefoxとWebKitの操作テストを追加した。
- 両エンジンでイージー測定画面を開き、書き出し動画labelからfile chooserが開くこと、テスト用同一ファイルを2回選択できること、`change` が2回発生してinput値がクリアされることを確認する。
- 基準動画labelからもfile chooserイベントが発生し、単一ファイル選択として扱われることを確認する。
- GitHub Actions run #46 でPlaywrightのChromium・Firefox・WebKitをインストールし、追加検査を実行した。**53/53 PASS、失敗0、キャンセル0、スキップ0**。
- [Run #46](https://github.com/Show928/VideoBench/actions/runs/48790852303)
- [Run #46のスクリーンショットartifact](https://github.com/Show928/VideoBench/actions/runs/48790852303/artifacts/16525068766)
- これはデスクトップOS上のブラウザーエンジンテストであり、iOS/iPadOS Safariの実機操作を代替するものではない。

**判定：** CI上のChromium／Firefox／WebKitではfile chooser連携とexport再選択が通過。これはエンジン単位のブラウザー検査であり、Windows/macOSやiPhone/iPad/AndroidのOS固有ピッカー・タッチ動作の実機合格を意味しない。

## 14. キーボード操作・フォーカス表示の回帰検証（2026-12-11）

- `tests/file-picker-browser.test.cjs` に、キーボード経由でファイル選択UIへ到達し、ネイティブなinput操作を起動するテストを追加した。
- Chromium／Firefox／WebKitの各エンジンで、Tab／Shift+Tabによる実inputへのフォーカス移動、`:focus-visible` の成立、関連label上の3pxフォーカスリングを検査する。
- Spaceキーで書き出し動画・基準動画のfile chooserが起動することを確認する。
- 書き出し動画側ではキーボード操作だけで同じfixtureを2回選び、changeが2回発生してinput値が毎回クリアされることを確認する。
- GitHub Actions Run #47：**54/54 PASS、失敗0、キャンセル0、スキップ0**。
- [Run #47](https://github.com/Show928/VideoBench/actions/runs/48792018199)
- [Run #47のスクリーンショットartifact](https://github.com/Show928/VideoBench/actions/runs/48792018199/artifacts/16526885407)

**検証範囲の限界：** これはPlaywrightによるデスクトップブラウザーエンジン上のキーボードイベント・focus-visible・file chooser連携試験であり、Windows/macOS/iOS/iPadOS/AndroidのOSネイティブピッカー、実機キーボード、タッチ、キャンセル後の実機状態を保証しない。実機受入とGitHub Pages配信版の確認は引き続き未完了。

## 15. GitHub Pages build／deploy結果（2026-12-11）

- GitHub Pages標準の `pages build and deployment` Run #164 が、main SHA `c591263fe13387ec0d7f668781994ca854bed0f5` を対象に実行された。
- Run #164（ID `48792378563`）：**completed / success**。
- buildジョブ：Jekyll buildとPages artifact uploadがsuccess。
- deployジョブ：`actions/deploy-pages@v5` が対象SHAでデプロイを作成し、ログに `Reported success!` が記録された。
- GitHub Actionsが報告したenvironment URL：[https://show928.github.io/VideoBench/](https://show928.github.io/VideoBench/)。
- [Pages build／deploy Run #164](https://github.com/Show928/VideoBench/actions/runs/48792378563)。
- 後続の相対比較UI修正を含む最新main SHA `5879c3529b44742d28ca4e4a0237a5f4d6d36812` も、Pages Run #166でbuild／deploy success：[Run #166](https://github.com/Show928/VideoBench/actions/runs/48934972602)。

**判定の切り分け：** Pagesのビルドとデプロイ処理がGitHub Actions上で成功したことは確認済み。ただし、この実行環境では公開URLのHTTP本文をweb取得・直接ネットワーク接続で確認できなかったため、利用者向けブラウザーでの最新表示・画面崩れ・ファイル選択操作は未判定。OSネイティブpickerとタッチ操作を含む実機受入も未完了。

