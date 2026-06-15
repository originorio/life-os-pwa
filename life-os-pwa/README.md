# Personal Life OS PWA

明日からiPhoneで使うための、サーバー不要・ローカル保存型PWAです。

## できること

- 毎日のメンタル、フィジカル、ファイナンス、クライミング、写真/学習ログ入力
- 日次分析
- 7日平均と推移グラフ
- 週次レビュー
- ChatGPT貼り付け用の深掘り分析プロンプト生成
- JSONバックアップ、JSON復元、CSV書き出し
- PWAとしてホーム画面追加
- オフラインキャッシュ

## 重要

データはiPhone/Safariのローカル保存です。Safariのデータ削除、機種変更、別ブラウザ利用で消える可能性があります。定期的にJSONバックアップしてください。

## 使い始め方：最短

1. このZIPを解凍する。
2. フォルダごと Netlify Drop / Vercel / GitHub Pages などでHTTPS公開する。
3. iPhoneのSafariで公開URLを開く。
4. 共有ボタン → ホーム画面に追加。
5. ホーム画面の「Life OS」から起動する。

## API連携について

この初版はOpenAI APIキーを使いません。APIキーをブラウザやiPhoneアプリ内に置くのは危険なため、GPT分析を自動化する場合は次版でバックエンド/Cloudflare Workers/Serverless Functionsを追加してください。

## ファイル構成

- index.html: 画面
- app.css: デザイン
- app.js: ローカル保存、分析、グラフ、書き出し
- manifest.webmanifest: PWA設定
- sw.js: オフラインキャッシュ
- icons/: ホーム画面アイコン
