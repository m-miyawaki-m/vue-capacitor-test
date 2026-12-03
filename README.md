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

### ブラウザのコンソールで比較する

開発サーバー（`npm run dev`）でだけ、DevTools のコンソールに `console.info` のログが出ます。本番ビルドには含まれません。応答本文は出さず、商品コード・件数・失敗の種類と状態コードだけを出します。

1. DevTools のコンソールを開き、フィルターに `検索PoC` と入力する（ログレベルの「情報」を表示）。
2. `/inventory` で検索し、同じ条件でもう一度検索する。続けて「Vue Query 併用版」に移り、同じ操作をする。
3. ページを往復し、復帰時のログを見る。

| ラベル | 出る内容 |
| --- | --- |
| `[検索PoC][Pinia 単独版]` | 検索確定・同条件の再検索、Store action 取得開始、取得成功（件数）・取得失敗、ページ復帰時の Pinia Store からの復元 |
| `[検索PoC][Pinia+Query 版]` | 検索確定・同条件の再検索（refetch）、Query 取得開始、取得成功（件数）・取得失敗、ページ復帰時の Query キャッシュからの復元 |
| `[検索PoC][HTTP]` | Axios で実際に送った HTTP メソッドと応答の状態コード |

ページ復帰の直後に `[HTTP] GET` が出なければ、通信せずに復元しています。キャッシュや Store に結果がないときは「結果なし（復元なし）」と出ます。前回の成功結果が残っているときだけ、失敗ログに「前回の成功結果は…に保持」と付きます。

### 書き込み系 API

`open.yaml` には、検索の GET のほかに、`POST /api/inventory` と `PUT`・`PATCH`・`DELETE /api/inventory/{productCode}` を定義しています。登録の POST は API 契約とテストで確認しています。Prism の応答は固定で、書き込んでも後続の GET の結果は変わりません。詳細は[実装と比較記録](docs/08-poc/vue-search-state-poc-result.md#書き込み系-api-の契約)を参照してください。

```sh
# PATCH の部分更新（Prism が起動中のとき）
curl -X PATCH -H 'Content-Type: application/json' -d '{"quantity":75}' http://127.0.0.1:4010/api/inventory/A001
```

### 編集（PUT・PATCH・DELETE）

両ページとも、結果の行の「編集」から商品名と数量を編集できます。

- 全更新は PUT で両項目を送ります。
- 一部更新は、元の値と比べて変わった項目だけを PATCH で送ります。差分がなければ通信しません。
- 削除は確認してから DELETE を送ります。

Pinia 単独版は Store action が生成 Axios 関数を呼びます。併用版は生成 mutation で送り、Query キャッシュを更新します。どちらも、応答を生成 Zod で検証してから反映します。失敗したときは、元の結果と編集中の値を残してエラーを表示します。書き込み中と検索の取得中は、行の選択と送信を止めます。

Prism は固定応答なので、成功後は送信した値を画面側で反映します（削除は行を除去します）。再検索すると固定データに戻ります。通信の流れは、上記のコンソールログで確認できます。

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
