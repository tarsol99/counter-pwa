# Lift Counter PWA

iPhoneでホーム画面追加して使う、筋トレ向けのカウンターPWAです。  
シンプルな回数カウンターを土台に、セット数、休憩タイマー、履歴、テーマ切り替え、デザイン選択まで拡張しています。

## 主な機能

- 大きな中央カウント表示
- `+` `-` ボタンでの回数操作
- 長押し連続カウント
- セット数カウンター
- 休憩タイマー
- タイマー終了音
- 履歴保存
- テーマ切り替え
- デザイン選択画面
- `localStorage` による自動保存
- PWA対応

## ファイル構成

```text
counter-pwa/
  index.html
  styles.css
  app.js
  theme-catalog.js
  manifest.webmanifest
  sw.js
  icons/
    icon.svg
    icon-192.png
    icon-512.png
    apple-touch-icon.png
```

## 今回の拡張ポイント

### 1. 既存カウンターを維持

- 中央の大きな回数表示
- `+` `-` の大きな押しやすいボタン
- 長押し連続カウント
- 回数リセット
- カウンター名保存
- PWA対応

### 2. 追加機能

- セット数カウンター
- 休憩タイマー
- 履歴機能
- デザイン選択シート
- クイックテーマ切り替え

### 3. 保守しやすい構造

- `app.js`
  状態管理、イベント処理、履歴、タイマー、描画を担当
- `theme-catalog.js`
  カテゴリ一覧とテーマ定義を担当
- `styles.css`
  レイアウトと見た目のベースを担当

テーマ追加時は、基本的に `theme-catalog.js` に1件追加するだけで済む構成です。


## GitHubに公開するおすすめ手順

このワークスペース全体ではなく、`counter-pwa` フォルダだけをGitHubに上げるのがおすすめです。

```bash
cd counter-pwa
git init
git add .
git commit -m "Initial commit"
```

そのあとGitHubで新しいリポジトリを作り、表示されたURLを使って push してください。



## Vercelで公開

1. GitHub に push
2. Vercel で `New Project`
3. リポジトリを選択
4. `Root Directory` を `counter-pwa` に設定
5. Framework Preset は `Other`
6. Deploy

## iPhoneでホーム画面追加

1. Safari で公開URLを開く
2. 共有メニューを開く
3. `ホーム画面に追加`
4. 名前を確認して追加

## 今後テーマを追加する方法

`theme-catalog.js` の `THEMES` 配列に1件追加します。

必要な項目:

- `id`
- `name`
- `category`
- `description`
- `tokens`

`tokens` に入れる代表例:

- `bg-top`
- `bg-bottom`
- `surface`
- `surface-strong`
- `border`
- `text-main`
- `text-soft`
- `accent`
- `muted-button`
- `button-text`
- `font-ui`
- `font-number`
- `panel-radius`
- `block-radius`

カテゴリを増やしたい場合は、同じファイルの `THEME_CATEGORIES` に追加すれば、デザイン画面にもそのまま反映されます。
