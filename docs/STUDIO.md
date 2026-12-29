# 項目別精密測定ガイド

## 起動

プロジェクト全体を展開し、Python 3.10以上、FFmpeg（`ffmpeg` と `ffprobe`）、および `requirements.txt` の依存関係を用意します。追加素材の生成には Playwright Chromium も必要です。

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 -m playwright install chromium
python3 start.py
```

ブラウザーで `http://127.0.0.1:8765/` を開きます。Windowsでは同じ環境を準備したあと `start.bat` からも起動できます。終了はターミナルで Ctrl+C です。

## 精密測定

「マニュアル分析」から項目を選択し、対象の基準素材と書き出し動画を指定します。素材生成や測定条件の詳細は、アプリ内の各ツールの説明に従ってください。基準素材がない設定はローカルで生成できますが、処理速度や復号互換性は端末とFFmpegの構成に依存します。

### 短時間の動作確認

「重複フレーム兆候」で基準動画自身を比較し、終了位置を `4` にすると短い範囲で確認できます。
