# 蔵書（Web / PWA）

ミニマルな蔵書管理 Web アプリです。iPhone では Safari で開き「ホーム画面に追加」して使います。

## 機能

- 本の登録（タイトル・著者・訳者・出版社）
- カメラ撮影または **端末内の写真** から OCR → 書誌データベースで自動補完
- タイトル順 / 著者順の切替時にタブと一覧が横にスライド
- 漢字タイトルは読みを自動推定して五十音（あかさたな…）に分類（英数字・記号のみ「他」）
- 一覧（文字のみ、写真なし）
- タイトル・著者・訳者・出版社での検索
- タイトル順 / 著者順のワンタップ並び替え
- 端末内に保存（IndexedDB）

## ローカルで試す（Windows）

カメラを使うには **HTTPS** が必要です。次のどちらかを使ってください。

### 方法 A: Cloudflare Pages（おすすめ・無料）

1. [GitHub](https://github.com) にリポジトリを作成してこのフォルダを push
2. [Cloudflare Pages](https://pages.cloudflare.com/) でプロジェクト作成 → GitHub 連携
3. ビルド設定は不要（静的サイト）
4. 発行された `https://xxxx.pages.dev` を iPhone Safari で開く

### 方法 B: 一時的に PC だけ確認（手入力のみ）

#### いちばん簡単: `start-server.bat` をダブルクリック

1. エクスプローラーで `bookshelf-web` フォルダを開く
2. **`start-server.bat`** をダブルクリック
3. 黒い画面に `http://localhost:3000` と出たら、ブラウザでその URL を開く
4. **黒い画面は閉じない**（閉じると接続エラーになる）

#### `node` が認識されないとき

PowerShell で `node` と打ってエラーになる場合、**Node.js が未インストール**です。

1. https://nodejs.org/ を開く
2. **LTS** の「Windows Installer (.msi)」をダウンロード
3. インストール（「Add to PATH」にチェックが入っていることを確認）
4. **PC を再起動**
5. もう一度 `start-server.bat` をダブルクリック

#### Node なしでとりあえず画面だけ見る

`index.html` を右クリック → **プログラムから開く** → Edge または Chrome

- 一覧・登録・ソートは動くことが多いです
- カメラ OCR は **HTTPS の公開 URL**（Cloudflare Pages 等）で試してください

カメラ OCR は HTTPS 環境（iPhone + 公開 URL）で確認してください。

## iPhone で使う

1. **HTTPS** の URL を Safari で開く
2. 共有ボタン → **ホーム画面に追加**
3. ホーム画面のアイコンから起動

## ファイル構成

```
bookshelf-web/
├── index.html
├── manifest.json
├── css/style.css
├── js/
│   ├── app.js       # 画面・一覧・ソート
│   ├── storage.js   # IndexedDB
│   ├── ocr.js       # 文字認識
│   └── parser.js    # OCR 結果の解析
└── icons/icon.svg
```

## OCR・自動補完のコツ

- **奥付**に ISBN・著者・出版社が載っているので、そこを撮ると補完精度が最も上がります
- 表紙だけでも、**出版社名（岩波、講談社など）やシリーズ名**が写っていれば書誌検索の手がかりになります
- 写真に写っていない項目は、Open Library / Google Books から推測して埋めます（要インターネット）
- 装丁だけで100%当てるわけではありません。保存前に必ず内容を確認してください
