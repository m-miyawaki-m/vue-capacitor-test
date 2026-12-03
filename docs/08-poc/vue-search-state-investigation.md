# 在庫 API の状態管理に関する調査報告書

## 結論

**今回の在庫画面では、Pinia Store と共通の差分検証関数で足りる。** 一覧が1つで、検索時に GET を実行し、更新後もその一覧を再取得する運用を前提とする。TanStack Vue Query を導入しても、編集差分の特定と PATCH 本文の検証は必要になる。この条件では再取得する一覧が1つなので、キャッシュで通信を省ける場面が限られる。

推奨案は Pinia 単独版とする。採用方式は人間が確定する。複数画面で同じ取得結果を共有する、同じ条件の結果を一定時間再利用できる、あるいは書き込みが複数の一覧・詳細に影響する要件が生じたら、Query 版を再評価する。

## 調査範囲と確認結果

同じ `open.yaml` から Orval で Axios リクエスト関数、Vue Query composable・mutation、Zod スキーマを生成した。Pinia 単独版と Query 版の双方で、共通フォームから PUT・PATCH・DELETE を送信した。POST は生成クライアントと Prism の契約テストで確認した。 [PoC の実装と比較記録](https://github.com/m-miyawaki-m/vue-capacitor-test/blob/6df242f9d557ce7a0cd9ab31b9112ef31e9ab1a0/docs/08-poc/vue-search-state-poc-result.md)

- 数量だけ変更すると、両版とも `PATCH /api/inventory/A001` に `{"quantity":12}` のような差分だけを送る。差分がなければ通信しない。差分の作成は共通の TypeScript 関数で行い、PATCH の送信前に生成 Zod スキーマで検証する。
- 1レコードの本文と、商品コード付き差分の配列を検証した。配列では各行の本文、商品コードの重複、不正な行の位置を確認する。配列はクライアント側の検証用であり、一括送信 API と複数行編集 UI は今回の範囲外とした。
- 書き込みが成功すると、Pinia 版は Store、Query 版は Query キャッシュの一覧を更新する。失敗時は取得済みの結果と編集中の値を保持する。Prism は手書きの固定応答を返すため、書き込み直後の GET は行わず、PUT・PATCH では送信済みの値を反映し、DELETE は行を除いた。手動で再検索すると固定値に戻る。サーバーへの永続化や実 API の再取得時間は測定していない。
- Vitest 127件と型チェックで、既存の画面・API 契約と追加の1件・配列検証が通ることを確認した。 [実装レビュー](../reviews/vue-search-state-poc/09-patch-validation-review/README.md)

## HTTP メソッド別の比較

以下は今回の在庫 API での比較。POST は登録、PUT は1件の編集可能項目の全置換、PATCH は1件の部分更新、DELETE は1件の削除として扱う。比較対象のキャッシュはクライアントが保持する GET の結果。 [HTTP メソッドの仕様](https://www.rfc-editor.org/rfc/rfc9110.html#name-methods) · [PATCH の仕様](https://www.rfc-editor.org/info/rfc5789/)

| メソッド | Pinia Store 単独のメリットとデメリット | TanStack Vue Query のメリットとデメリット |
| --- | --- | --- |
| GET／検索・取得 | **利点**。検索ボタンから action を呼び、結果を Store に保存する流れが明確。**負担**。条件別の保持、期限、取得中・失敗、古い応答の反映防止を自前で扱う。 | **利点**。条件別キー、保持期限、取得状態、同一キーの要求共有を利用できる。**負担**。常に最新取得する要件では通信削減が乏しく、明示操作だけに絞るには再取得設定が必要。 |
| POST／登録 | **利点**。登録が成功したら表示中の一覧を再取得する action を明示できる。**負担**。二重送信の防止と失敗状態を実装する。取得結果へ直接追加する場合は絞り込みや並び順も考慮する。 | **利点**。mutation の送信状態を使い、登録が影響する複数の一覧をキーで無効化できる。**負担**。作成された行がどの検索結果やページに属するかは API の条件に従って判断する必要がある。 |
| PUT／全置換 | **利点**。商品コードで対象行を特定し、成功応答で置換するか一覧を取り直す流れが簡潔。**負担**。同じ行を複数条件で保持している場合は、それぞれの更新か破棄が必要。 | **利点**。確定した応答を該当キャッシュに反映するか、関連キーを無効化して再取得できる。**負担**。一覧が1つで毎回取り直すなら、関連キーを管理する効果は小さい。 |
| DELETE／削除 | **利点**。204 成功後、対象行を除くか一覧を取り直す。**負担**。複数の一覧で行の除去、件数、ページ境界を揃える場合は処理が増える。 | **利点**。対象の詳細と関連一覧をキーで特定し、破棄や再取得を実行できる。**負担**。行や件数をクライアントで修正するなら、対象となるキャッシュとページ補完の方針を決める必要がある。 |
| PATCH／部分更新 | **利点**。共通関数で作った差分を action に渡し、成功後に一覧を取り直せば、単一一覧では扱いやすい。**負担**。送信中・失敗・前回結果の保持や、複数条件への反映を実装する。 | **利点**。生成 mutation とその状態を使い、影響する一覧・詳細を無効化できる。**負担**。変更項目の検出、本文の検証、反映・再取得するキーの選択はアプリ側に残る。 |

Vue Query は mutation に渡された値と送信状態を管理する。成功後はキャッシュの直接更新やキーの無効化を選べるが、どこを更新するかはアプリで指定する。 [Vue Query の mutation](https://tanstack.com/query/latest/docs/framework/vue/guides/mutations) · [キャッシュの無効化](https://tanstack.com/query/latest/docs/framework/vue/guides/query-invalidation) · [成功応答によるキャッシュ更新](https://tanstack.com/query/latest/docs/framework/vue/guides/updates-from-mutation-responses)

## ローディングと二重送信

**通信状態を標準で観測できることは Query の利点。** GET は `isFetching` で初回取得・再取得中を判定でき、書き込みは mutation の `isPending`、`isError`、`isSuccess` を使える。`useIsMutating` では、画面を離れて戻った場合も対象 mutation の未完了件数を参照できる。ローディング表示やボタンの無効化は、それらの値を UI に結び付ける。Pinia 版は GET の `entry.loading` と書き込みの `edit.pending` を action 内で管理する。 [Query の取得状態](https://tanstack.com/query/latest/docs/framework/vue/guides/queries) · [mutation の状態](https://tanstack.com/query/latest/docs/framework/vue/guides/mutations) · [未完了件数の参照](https://tanstack.com/query/latest/docs/framework/vue/reference/functions/useIsMutating)

**書き込みの二重送信防止には画面側のガードが必要。** 同一キーの GET では、進行中の取得を共有できる。ただし既存データがある場合、`refetch()` は既定の `cancelRefetch: true` で進行中の取得を取り消し、新たに取得する。PoC では取得中の検索ボタンを無効にしている。書き込みは `mutate` を呼ぶたびに mutation を作成し、既定では並行に実行できる。同じ `scope.id` にすると順番待ちになるため、連打された要求の実行を取り消す用途には使えない。PoC の Query 版は `isPending` と `useIsMutating` で操作を無効にし、状態が画面に反映される前の連打は同期的に立てる `inFlight` フラグで止める。Pinia 版は action の先頭で `edit.pending` を確認し、送信前に立てる。Vitest では両版で、削除確認を閉じた後の連打と、PATCH 送信中に再送・行選択・検索を試した場合に、書き込みの送信が1回で済むことを確認した。 [Vue Query の mutation と実行順序](https://tanstack.com/query/latest/docs/framework/vue/guides/mutations) · [PoC の Query 版](https://github.com/m-miyawaki-m/vue-capacitor-test/blob/6df242f9d557ce7a0cd9ab31b9112ef31e9ab1a0/src/features/inventoryEdit/useQueryInventoryEdit.ts) · [PoC の Pinia 版](https://github.com/m-miyawaki-m/vue-capacitor-test/blob/6df242f9d557ce7a0cd9ab31b9112ef31e9ab1a0/src/stores/inventoryStore.ts)

### UI とロジックの対策

UI 側はボタンの無効化とローディング表示で連打を抑える。ロジック側は送信関数の入口で処理中なら戻り、最初の `await` より前に状態を確保する。これにより、再描画前の連打や、別のイベント経由で送信関数が呼ばれた場合も止められる。

Pinia 単独版では処理中の状態と入口のガードをアプリで実装する。Vue Query は `isPending` と `useIsMutating` を提供するので、表示や画面横断の判定には既存機能を利用できる。どの呼び出しを拒否するかはアプリで決め、送信開始直後の連打には同期的なガードを使う。`scope.id` は各要求を順番に実行するための仕組みで、重複の破棄には使えない。

### ローディング状態を置く場所

| 要件 | 実装方針 |
| --- | --- |
| 送信元が1つのフォームで、処理中の表示もその画面だけで十分 | Vue のコンポーネントまたは共通 composable に `submitting` の `ref` を置く。送信関数の先頭で確認し、最初の `await` より前に立てる。ボタンの無効化とローディング表示に同じ値を使い、`finally` で戻す。取得中の表示も画面内なら同じ考え方で扱える。並行 GET を許す場合の応答の反映は、最新の要求かの判定や条件別の保持で扱う。 |
| 画面を離れて戻っても送信中を表示する、または一覧と詳細など複数箇所から同じ処理を呼ぶ | Pinia 単独版では、送信状態とガードを共有の Store action に置く。各画面で別々にフラグを持つと、別経路の送信を止められない。Query 版では mutation の未完了状態を画面間で参照できる。送信を止めるロジックも共有し、状態の通知を待たずにガードを立てる。 |

現行 PoC は送信中のページ往復も検証するため、Pinia 版で `edit.pending` を Store に置く。単一フォームのローディング表示と連打防止だけが要件なら、Vue 側のローカル状態で足りる。この用途だけで Query を採用する必要性は低い。ここで扱うガードの範囲は同じクライアント上の操作で、別タブや通信再試行による重複は、登録時の商品コードの一意性と HTTP 409 など、API 側で扱う。

## キャッシュの活用が難しい理由

1. **検索時に最新状態を要求する。** 同じ条件でも検索確定時には GET する。PoC の Query 版は `staleTime: 0` で、画面再表示・フォーカス復帰・再接続の自動再取得を無効にして比較した。保存済みの一覧は、保持期限内のページ復帰時や、再取得失敗時の前回結果の表示に使えるが、検索操作の通信は省けない。今回の Pinia 版でも、同様の復元と前回結果の表示を実現した。
2. **更新後に一覧を再取得する。** フィルタ、並び順、ページングを API 側で決める場合、送信した項目だけから一覧の正しい構成は確定できない。現行の前提では、1回の書き込みの後に表示中の一覧を1回 GET するため、両版ともリクエストは計2回となる。これは運用方針から導いた回数で、Prism で永続化を測定した結果ではない。
3. **共有する取得結果が少ない。** 複数の一覧や詳細が影響を受ける場合は Query のキーによる無効化が活きる。単一一覧では対象を特定する処理が小さく、Pinia の action で直接取り直せる。Query には送信・取得状態や保持期限を任せられる利点が残るが、今回の PATCH 差分管理を簡略化する効果はない。

## 採用案の実装方針

- 編集前の取得結果を保持し、編集中の値とは分ける。送信可能な差分は共通の TypeScript 関数で作成・検証する。複数行の編集が必要になった場合は、商品コードごとの未送信差分を編集用 Store に置き、送信前に配列として検証する。
- Pinia の action から Orval 生成の Axios 関数を呼ぶ。実 API 接続後は、書き込みの成功後に表示中の一覧を再取得し、検証済みの GET 結果を Store に格納して表示する。書き込み失敗時は編集中の値を残す。書き込みが成功して GET だけが失敗した場合は、再取得失敗として表示し、書き込みの再送とは区別する。
- 同じ商品を含む複数条件の結果を保持する場合は、影響する非表示の結果を破棄するか再取得する。Query を再評価する際は、対象キーの数、再利用してよい時間、実 API で省ける GET の回数を確認する。

[状態管理と実装方針の詳細](vue-search-state-management.md) · [PoC 方針](vue-search-state-poc.md)
