# 在庫検索・編集の状態管理と実装方針

同じ在庫検索と PUT・PATCH・DELETE を、Pinia 単独版と TanStack Query 版で比較する。API 契約、通信、入力検証、PATCH 本文の作り方は共通にし、**取得結果と通信状態をどこで管理するか**を比較する。実装の参照点は [PR #4 の c7be3dc](https://github.com/m-miyawaki-m/vue-capacitor-test/tree/c7be3dc05649c2bcfb4aa5ca508c8e44fa0d0d11)。

## 状態の持ち場所

| 状態・処理 | Pinia 単独版 `/inventory` | TanStack Query 版 `/inventory-query` |
| --- | --- | --- |
| 入力中の検索条件 | ページ内の状態 | ページ内の状態 |
| 確定した商品コード | 検索結果と同じ Pinia Store | ページ往復で復元するための Pinia Store。この Store が持つのは検索条件だけ |
| GET の取得結果、取得中、エラー | Pinia が条件ごとに保持。画面は Store から一覧を表示 | TanStack Query がクエリキーごとに保持。画面は Query の結果から一覧を表示 |
| 編集開始時の値と入力途中の値 | 共通フォームのローカル状態 | 共通フォームのローカル状態 |
| PUT・PATCH・DELETE の送信 | Pinia の action から Orval 生成の Axios 関数を呼ぶ。送信中・エラーも action で扱う | Orval が生成する mutation を呼ぶ。送信中の状態を利用し、画面に出すエラーも扱う |
| 書き込み成功後 | 対象の商品コードを含む保持済みの一覧を Store 内で更新 | 対象の商品コードを含む一覧のキャッシュを更新。取得結果は Query キャッシュに置く |

Pinia は取得から保存、条件ごとの保持、再検索失敗時の前回結果の扱いを明示的に実装する。Query 版ではこれらを Query のキー、キャッシュ、取得状態に任せられる。更新後の一覧をどう整合させるかは両方式で決める。今回の併用版では、表示用データを Query キャッシュと Pinia に二重に持つ同期処理を設けない。

## PATCH の差分生成

両版で同じ `inventoryEditLogic.ts` と `useInventoryEditForm.ts` を使う。

1. 編集開始時の行をスナップショットとして取り、フォームの入力値を別に持つ。編集中の入力は Store や Query キャッシュの一覧に反映しない。
2. 送信時に商品名と数量を検証し、入力値を元の値と比較する。例として数量が `120` から `12` に変わった場合は、`PATCH /api/inventory/A001` に `{"quantity":12}` を送る。未変更の項目を本文に加えない。差分が空なら通信しない。
3. PUT は商品名と数量の両方を送る。DELETE は対象コードを URL で指定し、確認後に送る。商品コードは編集フォームの本文に含めない。
4. 更新要求が成功してから一覧を反映する。エラー時は最後の成功結果と編集中の入力を残す。送信中は重複操作を抑止する。一覧の取得中も行選択と編集送信を止め、処理中の GET が書き込み後の値を上書きするのを防ぐ。

**TanStack Query の mutation は、元のレコードとフォームの値を比較して PATCH 本文を生成する機能を持たない。** mutation が受け取るのはアプリが渡した値で、送信中・成功・失敗の状態を管理する。変更項目の特定は、Pinia 版と Query 版で共通のフォームロジックが担う。Pinia の `$patch()` は Store の状態更新を行う。HTTP PATCH の本文を作る処理は、両版で同じ関数を使う。

## 1件と配列の送信前検証

差分生成は「何が変わったか」、検証は「その値を送れるか」を判定する。検証は Orval が生成した Zod スキーマを再利用し、データの保存先に依存させない。

| 対象 | 検証するデータ | 確認する条件 |
| --- | --- | --- |
| 1件 | `{"quantity":12}` | 変更項目が1つ以上あり、商品名・数量の型と値が契約を満たす。空の本文、未知キー、`null`、負の数量などは拒否する |
| 複数件 | `[{"productCode":"A001","changes":{"quantity":12}}]` | 配列は1件以上。各行の商品コードと差分を検証し、同じコードの重複を拒否する。不正な行は配列の位置から特定できる |

実装は `src/features/inventoryEdit/patchValidation.ts` に置く。両版の共通フォームは送信前に `validatePatchBody(body)` を呼ぶ。将来の一括送信では `validatePendingPatches(rows)` を使い、失敗時は `issues` の `path` と行番号（0始まりのインデックス）で位置を示す。

複数行をためて送る場合は、取得結果とは別に未送信の差分を商品コード別に保持する。入力時にエラーをフィードバックし、送信前に保持した差分の配列を検証する。この配列はクライアント側の検証用で、現行の単一レコード PATCH には1件ずつ結果を展開して送る。複数件を1つの HTTP リクエストで送る契約、編集バッファと一括送信 UI は今回の検証関数の対象外。

## 実装の境界

| 場所 | 責務 |
| --- | --- |
| `open.yaml`・`orval.config.ts` | GET・POST・PUT・PATCH・DELETE の契約。Axios 関数、型、Vue Query composable・mutation、Zod スキーマを生成 |
| `src/api/inventoryMutator.ts`・`src/api/inventoryWrite.ts` | HTTP エラーを画面側で扱える形に揃え、成功本文を生成 Zod で検証。DELETE は 204 を確認 |
| `src/features/inventoryEdit/inventoryEditLogic.ts`・`useInventoryEditForm.ts` | 元値と入力値の分離、検証、差分生成、編集操作 |
| `src/stores/inventoryStore.ts`・`src/features/inventoryEdit/usePiniaInventoryEdit.ts` | Pinia 版の取得・送信と Store への反映 |
| `src/features/inventoryEdit/useQueryInventoryEdit.ts` | Query 版の生成 mutation と、対象の商品コードを含むすべての一覧キャッシュへの反映 |
| `src/components/InventoryEditor.vue` など | 両版共通の入力欄と操作。処理は TypeScript 側へ渡す |

## Prism と実 API での反映方針

現行 PoC の Prism は `open.yaml` に手書きした固定例を返す。任意の送信値を反映した応答にはならないため、PUT・PATCH 成功後は送信済みの値を画面に反映し、DELETE 成功後は行を除く。再検索すると固定データに戻る。

実 API に接続するときは、サーバーが確定した応答を反映するか、影響する一覧を再取得する。検索条件に該当する行が増減する書き込みでは、商品コードが既存結果に含まれるかだけで影響範囲を判断しない。Query 版で現在の `refetchOnMount: false` を維持する場合は、表示中の影響キーを無効化して再取得し、表示されていない影響キャッシュは破棄して次回の表示で取り直す。Pinia 版は表示中の条件を action から再取得し、ほかの影響条件の保存済み結果を破棄して次に検索したときに取り直す。

現在は GET の mutator が共通 Axios インスタンスを使い、書き込みの生成関数は標準の Axios インスタンスを使う。実 API で認証、接続先やタイムアウトを共通化する場合は、書き込み側も共通インスタンスに接続する。

テストは Vitest で両版に同じ操作を行い、Prism への PUT・PATCH・DELETE の本文と件数、差分なしの無通信、成功後の表示、失敗時の保持、再検索を検証する。実 API の永続化、複数行の未送信変更の蓄積、編集履歴はこの PoC の対象外。

[採用案と HTTP メソッド別の比較は調査報告書を参照](vue-search-state-investigation.md)。

## この PoC で比較すること

差分生成の手間は両版で同じ。比較するのは、取得状態と条件別結果を自前で持つか、Query のキャッシュと mutation に任せるか、書き込み後に影響する一覧をどう更新・再取得するか。単一一覧の検索と編集で比べた結果を採用判断に使い、一覧・詳細など複数画面への展開は実際の要件に合わせて判断する。
