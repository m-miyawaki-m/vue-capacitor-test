# Vue 検索・状態管理 PoC の実装と比較記録

同じ在庫検索（`GET /api/inventory?productCode=...`）を、Pinia 単独版（`/inventory`）と Pinia + TanStack Vue Query 併用版（`/inventory-query`）で実装し、受入基準を確認した記録。方針はレビュー済みの「Vue 検索・状態管理 PoC」方針（Codex 管理）に従う。起動とテストの手順はルートの [README](../../README.md) にある。

## 構成

| 層 | 実装 |
| --- | --- |
| API 契約 | ルートの `open.yaml`（OpenAPI 3.0.3、手書き）。`productCode` は必須・前後空白なし。200 に normal・changed・empty の名前付き例、500 にエラー例。 |
| 生成 | Orval 8。`client: 'vue-query'`・`httpClient: 'axios'`・`mode: 'split'` でリクエスト関数・型・Query composable・キーを、`client: 'zod'` で応答スキーマを `src/api/generated/` に生成する。 |
| API 境界 | `listInventory` 専用 mutator（`src/api/inventoryMutator.ts`）。Axios の失敗を `ApiError`（`http`・`network`）に変換し、成功本文を生成 Zod で1回検証する（失敗は `contract`）。 |
| Pinia 単独版 | `src/stores/inventoryStore.ts`。最後の確定条件と、条件ごとの結果・取得中・エラーを `Map` で保持する。 |
| 併用版 | 生成 `useListInventory` と `src/stores/inventoryQueryCriteriaStore.ts`（確定条件のみ）。Query 既定値は `src/api/queryClient.ts`。 |
| 開発時ログ | `src/debug/searchLog.ts`。`import.meta.env.DEV` のときだけ `console.info` に版ごとのラベルで出し、本番ビルドでは除去される。実際の GET は共通 Axios のインターセプター、Query 版の取得開始・成否は QueryCache のイベントで記録する。確認手順は README。 |
| HTTP モック | Prism 5.14.2。開発時は Vite の `/api` プロキシ、Vitest は Axios Node HTTP アダプターで直接接続する。 |

## 書き込み系 API の契約

変更項目を送るため、`open.yaml` に登録・個別更新・削除の契約を追加した。既存の `GET /api/inventory` の契約と、`listInventory` 用の mutator は変えていない。PUT・PATCH・DELETE は両方の編集画面から実行できる。POST は契約テストで確認した。状態の永続化は対象外。

| 操作 | 成功 | 定義したエラー | 本文 |
| --- | --- | --- | --- |
| `POST /api/inventory`（`createInventory`） | 201・登録した在庫 | 409 登録済み、422 契約違反、500 | 商品コード・商品名・数量がすべて必須 |
| `PUT /api/inventory/{productCode}`（`replaceInventory`） | 200・置換後の在庫 | 404、422、500 | 商品名・数量がどちらも必須（全置換） |
| `PATCH /api/inventory/{productCode}`（`patchInventory`） | 200・更新後の在庫 | 404、422、500 | 商品名・数量のうち変更分だけ。空オブジェクト、null、未知のキー（`productCode` を含む）は 422 |
| `DELETE /api/inventory/{productCode}`（`deleteInventory`） | 204・本文なし | 404、500 | なし |

- **商品コード：** URL で識別し、PUT と PATCH の本文では変更できない。新規登録の商品コードとパスの値は、前後の空白に加えて単独の `.` と `..` も除く。この2つは URL のパス正規化で別のパスになるためで、実際に Prism でも `..` はルートが解決できず 404 になった。既存の検索クエリの制約は変えていない。
- **パスのエンコード：** Orval の `urlEncodeParameters: true` で、生成コードがパス値を `encodeURIComponent` してから埋め込む。`/`・`#`・`?` を含む値も1つのセグメントとして届くことを Prism で確認した。
- **生成 Zod：** 要求本文は `override.zod.strict.body` で未知のキーを拒否する。PATCH の `minProperties: 1` は Orval の Zod 生成では反映されないため、YAML に `anyOf`（商品名または数量のどちらかが必須）を併記した。これで生成 Zod と TypeScript 型でも空オブジェクトを拒否する。応答のスキーマは従来どおり未知のキーを除去する。
- **生成 Axios：** 書き込み系の生成関数・mutation は既定の `axios` を使い、GET 用 `apiClient` とは別のインスタンスを経由する。開発時の HTTP ログは両方のインスタンスに組み込む。実 API 接続時に認証や接続先を共通化する場合は、書き込み側も共通インスタンスに接続する。
- **Prism の応答は固定：** 書き込みの成功応答は YAML の例をそのまま返す。たとえば PATCH は、送った項目にかかわらず「数量 75」の例を返す。後続の GET の結果も変わらず、状態は保持しない（テストで確認済み）。404・409・500 は `Prefer: code=...` で選ぶ。

## 受入基準の確認結果

Vitest 10ファイル 127件で確認した。Prism への接続、開発時ログ、書き込み系 API の契約、編集 UI、PATCH の1件・配列検証を含む。両ページ共通の項目は同じテストを両ページに対して実行する。

| 基準 | 結果 | テスト |
| --- | --- | --- |
| AC1 初回表示・入力中・空白では通信せず、確定でトリム済み条件を1回送る | 両版で確認 | `tests/inventory.common.test.ts` |
| AC2 正常・空配列（0件）・HTTP 500・契約不一致・取得中表示 | 両版で確認。500 は Prism、契約不一致はテスト用アダプター | 同上、`tests/inventoryMutator.test.ts` |
| AC3 Pinia 版：Store から読める、ページ往復で復元、同条件再検索は GET 1回で更新 | 確認 | `tests/inventory.pinia.test.ts` |
| AC4 併用版：条件別キャッシュ、保持中の往復は通信なしで復元、保持期限後は GET 1回、同条件再検索は GET 1回で更新 | 確認。保持期限はテストだけ `gcTime: 50` を注入 | `tests/inventory.query.test.ts` |
| AC5 同条件再検索の失敗で前回結果とエラーを表示、別条件ではその条件の結果だけ表示 | 両版で確認。A001 は normal、B001 は changed を返して区別 | `tests/inventory.common.test.ts` |

テストが回帰を検出することを、実装を一時的に壊して確認した（併用版の refetch 分岐の削除、Pinia 版の失敗時の結果消去、`refetchOnMount: true`）。いずれも該当テストが失敗した。

## 比較（実際に試した結果）

| 観点 | Pinia 単独版 | Pinia + Vue Query 版 |
| --- | --- | --- |
| 状態管理コード（空行・コメント除く） | Store 42 行 + ページ 24 行 | 条件 Store 10 行 + ページ 38 行 + Query 既定値 17 行 |
| 取得中・エラー・前回結果の保持 | 自前で条件ごとに実装（開始時にエラー消去、成功時だけ結果更新、開始時の条件キーへ反映） | Query の標準動作（refetch 失敗時も `data` を保持し `error` を設定） |
| 同条件の再検索 | action を再実行するだけ | 確定条件と比較して `refetch()`、条件変更はキーの変化で取得、と分岐が必要 |
| 条件の切り替え | 常に GET。過去の結果は Store に残り続ける | キャッシュがあっても `staleTime: 0` で GET。未使用キャッシュは `gcTime` 後に破棄 |
| ページ往復 | Store が残る限り通信なしで復元（期限なし） | 保持期限内は通信なしで復元、期限後は確定条件で再取得 |
| 自動再取得の抑止 | 不要 | `refetchOnMount`・`refetchOnWindowFocus`・`refetchOnReconnect`・`retry` を明示的に無効化 |
| テストの準備 | Pinia だけ | Pinia と QueryClient（テストごとに新規作成）。保持期限は `gcTime` の注入が必要 |
| 実装で見つかった落とし穴 | 条件をオブジェクトのキーにすると `constructor` などの予約名を既存結果と誤認する。`Map` で解消し回帰テストを追加 | 生成 composable には確定条件の `computed` と `enabled` を渡し、キーと取得に同じ条件を使う。オプションを既定値に寄せたため、ページ側の設定は `enabled` だけになった |

## 比較（将来の見立て、未検証）

- 一覧と詳細の往復、登録後に複数の一覧を再取得するといった要件が加わると、Query 版はキーの無効化で対応できる。Pinia 単独版では鮮度管理と無効化を自前で増やす必要がある。
- 単一検索で「ボタンを押したら必ず最新を取る」運用だけなら、Pinia 単独版のほうが動作を読み取りやすく、既定値の抑止設定も要らない。
- 採用方式は人間が判断し、既存の在庫管理 PoC には採用した方式だけを残す。

## 採用版と環境

| 項目 | 版・内容 |
| --- | --- |
| Node.js / npm | 22.23.5 / 10.9.9（`.nvmrc`、`engines` は `>=22.22.2 <23`、`engine-strict`） |
| 主要依存 | Vue 3.5.47、Vuetify 4.3.6、Pinia 4.1.0、Vue Router 5.6.1、@tanstack/vue-query 5.108.4、Axios 1.22.0、Zod 4.6.7 |
| 開発依存 | Vite 8.4.1、Orval 8.51.0、Prism CLI 5.14.2、Vitest 5.1.2、jsdom 31.0.1、TypeScript 6.0.3、vue-tsc 3.3.14 |
| Prism の版 | 最新の 5.15.7 以降は Node 24.14 以上を要求するため、Node 22 で動く 5.14.2 を採用した。 |
| TypeScript の版 | 7 系ではなく、vue-tsc と組み合わせて実績のある 6.0.3 を採用した。 |
| `npm audit` | 14件（low 1・moderate 7・high 6）。いずれも開発依存（Prism・Orval）の推移依存で、アプリのバンドルには含まれない。Prism は内部で Faker を使うが、アプリとテストは直接依存しない。 |

## 残件

- Windows 側の Chrome での手動操作は未実施。WSL 上のヘッドレス Chromium（Chrome for Testing 153.0.8010.12）で両ページの検索・往復・再検索を自動操作して確認した（日本語フォント未導入のため画面の文字は確認対象外）。
- Playwright による E2E は本 PoC の対象外。
- 既存の在庫管理 PoC の通信・モック方式（Fetch・MSW・Faker）を見直すかは、比較後に判断する。
