# Vue Capacitor Test

Vue 3・Vuetify 4・Capacitor 8 を使った Android ハンディターミナル向けアプリの設計と PoC の記録です。

- [資料インデックス](docs/README.md)
- [在庫管理 PoC の計画](docs/08-poc/ht-inventory-poc.md)
- [Vue 検索・状態管理 PoC の実装と比較記録](docs/08-poc/vue-search-state-poc-result.md)
- [レビュー記録表](docs/reviews/README.md)

## Vue 検索・状態管理 PoC

同じ商品コード検索を2通りの状態管理で実装した Web アプリです。

| ページ | 状態管理 |
| --- | --- |
| `/inventory` | Pinia 単独。結果・取得中・エラーを確定条件ごとに Store で保持する。 |
| `/inventory-query` | Pinia + TanStack Vue Query。結果は Query キャッシュ、確定条件だけ Pinia。 |

API 契約はルートの `open.yaml`（手書き）です。Orval で Axios クライアント・Vue Query composable・Zod スキーマを `src/api/generated/` に生成し、HTTP モックには同じ YAML を読む Prism を使います。Faker と MSW は使いません。

### 準備

Node.js 22 系（22.22.2 以上）を使います。`.nvmrc` に検証した版を記載しています。

```sh
nvm use            # 22.23.5
npm ci
```

### 起動

2つのターミナルで実行します。ブラウザは相対 URL の `/api` を呼び、Vite のプロキシが Prism（既定 `http://127.0.0.1:4010`）へ中継します。接続先は `API_MOCK_TARGET` で変更できます。

```sh
npm run dev:mock   # Prism を 4010 番で起動
npm run dev        # Vite 開発サーバー
```

通常操作では Prism は `open.yaml` の最初の応答例（normal）を返します。

### API 生成

`open.yaml` を変更したら再生成し、生成物もコミットします。生成物は手で編集しません。

```sh
npm run api:generate
```

### テスト・型チェック・ビルド

```sh
npm test           # Vitest。Prism を空きポートで自動起動・停止する
npm run typecheck
npm run build
```

Vitest は jsdom 上で画面全体をマウントし、Axios の Node HTTP アダプターで実際に Prism へ接続します。テストではリクエストごとに `Prefer: example=...` / `Prefer: code=500` を付けて、条件ごとに異なる固定応答を選びます。契約不一致はテスト用 Axios アダプターで返します。ポートを固定したい場合は `PRISM_TEST_PORT` を指定します。
