# Vue 検索・状態管理 PoC

[Pinia 単独版と TanStack Query 併用版の構成図（PlantUML）](vue-search-state-poc.puml) · [SVG](vue-search-state-poc.svg) · [PNG](vue-search-state-poc.png)

[在庫検索・編集の状態管理と実装方針](vue-search-state-management.md) に、書き込み操作を追加した後の比較と実装方針をまとめる。

## 検索版の初期方針

以下は検索版を実装する時点の方針。追加した書き込み API と編集画面の検証結果は [実装と比較記録](vue-search-state-poc-result.md) を参照する。

Vue 3・Vuetify 4・Orval・Zod・Pinia・TanStack Vue Query を同じ Web アプリに入れ、検索フォームから GET を呼び、結果を保持・表示し、再検索で更新できることを確かめる。この Web アプリを既存の[在庫管理 PoC](ht-inventory-poc.md)の土台とし、在庫検索契約を引き継ぎ、この比較 PoC の HTTP モックには Prism を使う。今回のクライアント生成には Axios と Vue Query を使う。両ページで同じ商品コード検索を行い、状態管理ロジックを2通り実装する。

| ページ | 操作 | 結果の保持と更新 |
| --- | --- | --- |
| 在庫検索（Pinia 版） `/inventory` | 商品コードを入力して検索。 `GET /api/inventory?productCode=...` | Pinia の action が API を呼び、検証済み結果を確定条件ごとに保存する。画面は Store を参照し、再検索成功時に該当結果を置き換える。 |
| 在庫検索（Pinia + Vue Query 版） `/inventory-query` | 同じ商品コード検索と GET を実行。 | Vue Query が検証済み結果を API と確定条件からなるキーでキャッシュする。Pinia にはページに戻ったときに使う確定条件を保持する。 |

Vue Router の2ルートを薄いリンクで切り替える。各ページに Vuetify の入力欄、検索ボタンと結果一覧を置く。入力途中の値はページ内に持つ。併用版のレスポンスは Query キャッシュに保存する。今回の「更新」は再検索による結果の置き換えを指す。

## 実装の進め方と変更ファイル

1. Vue 3・TypeScript・Vite・npm で Web を初期化し、Vuetify 4、Vue Router、Pinia、`@tanstack/vue-query` を登録する。変更予定は `package.json`、ロックファイル、Vite・TypeScript 設定、`src/main.ts`、`src/App.vue`、ルーター設定。
2. `open.yaml` に既存の在庫検索契約を定義する。`orval.config.ts` の `client: 'vue-query'` と `httpClient: 'axios'` でリクエスト関数・型・Query composable・キーを生成し、同じ YAML からレスポンス用 Zod スキーマも生成する。在庫検索用の Axios mutator が成功応答の `response.data` を Zod で検証して返す。Pinia 版は生成されたリクエスト関数を action から呼び、併用版は生成された composable を使う。HTTP エラーと検証エラーは呼び出し元に伝える。生成物は `mode: split` で `src/api/generated/` に置く。開発・テスト用の HTTP モックは下記の Prism 構成で起動する。
3. `src/pages/` に2ページ、`src/stores/` にPinia 版のレスポンス Store と併用版の検索条件 Store を置く。両版の Store は独立させ、Pinia 版も最後に確定した条件を保存する。Pinia 版は結果・取得中・エラーを条件別に管理する。再検索開始時に該当条件のエラーを消し、成功結果は成功時だけ更新する。通信完了時はリクエスト開始時の条件キーに反映する。Query は検索条件が確定するまで無効、条件確定・変更はキーで取得、同条件の再検索は `refetch()` を使う。`staleTime: 0`、`gcTime: 5 * 60 * 1000`、`retry: false`、`refetchOnMount: false`、`refetchOnWindowFocus: false`、`refetchOnReconnect: false` とする。条件切替時の `placeholderData` は設定しない。キャッシュ失効後に戻った場合は保持した確定条件で再取得する。取得中は検索ボタンを無効にする。
4. Vitest と Prism でページから生成クライアントを経由する HTTP 連携を検証する。テストごとに Pinia と QueryClient を新規作成し、Node テストでは Axios インスタンスにテスト用の絶対 `baseURL` を設定する。ブラウザで両ページを操作し、表示・遷移・復元と使用ブラウザの版を PR に記録する。README に起動、API 生成、テストのコマンドを記載する。

## Prism の固定応答

`open.yaml` に通常、在庫数変更後、空配列の名前付き `examples` と HTTP 500 の応答を手書きする。同じ YAML を Orval の入力と `prism mock open.yaml` の入力に使う。Axios の接続先を Prism に向け、通常操作では既定の応答を使う。テストでのみ `Prefer: example=...` と `Prefer: code=500` を設定して応答を選ぶ。Faker と MSW はこの PoC の依存に含めない。

Zod 検証失敗のテストでは、テスト用の Axios アダプターでスキーマ違反の本文を返す。Prism と Orval が共有する API 契約には有効な応答例を置く。

## 受入基準案

| 基準 | 検証 |
| --- | --- |
| 両ページとも初回表示・入力中・空白入力では通信せず、検索確定でトリム済み条件を送る。 | Vitest から Prism に接続し、Axios の送信回数とクエリを確認する。 |
| 正常応答を表示し、空配列は0件、HTTP エラーと契約不一致はエラー、取得中は処理中と分かる。 | 正常・空・500 は Prism の固定応答を使い、契約不一致はテスト用 Axios アダプターで確認する。 |
| Pinia 版の検索結果は Pinia から読める。ページ往復で最後に確定した条件と結果を復元し、同条件の再検索は GET 1回で、成功すると結果が変わる。 | Prism の応答例を検索間で切り替え、Store と表示を確認する。 |
| 併用版は条件別に Query キャッシュを保持し、キャッシュ保持中のページ往復で条件と結果を復元できる。保持期限後に戻ると確定条件で GET 1回を行う。同条件の再検索も GET 1回で結果を更新する。 | QueryClient のデータと GET 回数、表示を確認する。 |
| 同条件の再検索失敗時は前回の成功結果とエラーを表示する。別条件に切り替えたときは、その条件に対応する結果を表示する。 | 両経路でエラー応答、条件切り替えを確認する。 |

## 比較結果と採用判断

PR に、再検索・条件切替・ページ往復の挙動、状態管理のコードと分岐、テストの準備、将来の一覧・詳細や登録後の再取得への適用を比較して記録する。実際に試した結果と将来の見立てを区別する。比較後に人間が既存在庫管理 PoC で採用する方式を決め、業務版には採用した方式を残す。

## 対象外と実装時の確認事項

- 共通業務レイアウト、Android・Capacitor 動作確認、実バックエンド、登録・更新 API、ブラウザ再読み込みをまたぐ永続化、結果の手動書き換え、HTTP リクエストのキャンセル検証は対象外。
- Web ブラウザと Prism を使う。既存計画の Node.js 22.22.2 以上の 22 系、Vite 8、Orval 8 を初期値とし、初期化時に Vue 3・Vuetify 4 との互換性と採用版を記録する。組み合わせの変更が必要なら方針に戻して判断する。
- 実装作業では既定ブランチから `feat/` ブランチを作り、PoC に必要な差分と検証結果を PR にまとめる。

[Vuetify 4 の導入手順](https://vuetifyjs.com/en/getting-started/installation/) · [Orval の出力設定](https://orval.dev/docs/reference/configuration/output/) · [既存の TanStack Query と Pinia の設計](../04-detailed-design/ht-tanstack-query-pinia.md)

[Prism のモックガイド](https://github.com/stoplightio/prism/blob/main/docs/guides/01-mocking.md) · [Prism の CLI ガイド](https://github.com/stoplightio/prism/blob/main/docs/getting-started/03-cli.md)
