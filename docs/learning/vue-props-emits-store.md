# props・emits と Store・TypeScript の責務分担（学習用）

この資料は、Vue コンポーネント（`.vue`）、TypeScript のロジック（composable・関数）、Pinia Store がそれぞれ何を受け持ち、親子のコンポーネントの間で props・emits・`v-model` をどう使い分けるかを、このリポジトリのコードで学ぶためのもの。

設計上のルールは次の資料を正とする。この資料はルールを増やさず、その理由と実例を説明する。

- [Vue 3・Vuetify 4 のコンポーネント実装方針](../04-detailed-design/ht-vue-components.md)
- [Pinia の状態管理方針](../04-detailed-design/ht-store.md)
- [在庫検索・編集の状態管理と実装方針](../08-poc/vue-search-state-management.md)

コードの行番号は、この資料を書いた時点（`main` の d695f7b）のもの。

## 1. 3つの持ち場

| 持ち場 | 受け持つこと | 持たないこと | このリポジトリの例 |
| --- | --- | --- | --- |
| `.vue`（ページ） | Store や composable を呼び出し、子コンポーネントに値と処理を配線する | 業務の判断、API の呼び出し方 | `src/pages/InventoryPiniaPage.vue` |
| `.vue`（部品） | 受け取った値の表示と、利用者の操作の通知 | どの Store があるか、操作の後に何をするか | `src/components/SearchForm.vue`、`InventoryResultList.vue` |
| TypeScript（composable・関数） | 入力の検証、差分の計算、操作の可否などの判断 | 画面の見た目 | `src/features/inventoryEdit/useInventoryEditForm.ts`、`inventoryEditLogic.ts` |
| Pinia Store | 画面をまたいで残す状態と、その状態を変える action | 表示の都合（どの部品にどう見せるか） | `src/stores/inventoryStore.ts` |

データと通知の向きを図にすると次のようになる。

```text
            Pinia Store（画面をまたいで残る状態・action）
                 ▲ action を呼ぶ        │ 状態を読む（storeToRefs）
                 │                      ▼
            ページ .vue（配線役） ── composable・関数（判断）を呼ぶ
              │ props / v-model ▼          ▲ emits / v-model
            部品 .vue（表示と操作の通知）
```

- 値は上から下へ流れる（Store → ページ → 部品）。
- 操作の通知は下から上へ戻る（部品 → ページ → Store の action）。
- 部品は Store を知らない。Store を知っているのはページだけ。

## 2. このデータはどこに置くか

新しい値を置く場所に迷ったら、上から順に問う。

1. **ページを離れて戻ったときも残したいか、別の画面と共有するか。** 残したいなら Store に置く。例: 確定した検索条件 `lastCriteria`、条件ごとの検索結果 `entries`（`src/stores/inventoryStore.ts:25-28`）。
2. **そのページの中だけで使う、入力途中の値か。** ページの `ref` に置く。例: 検索欄の入力 `input`（`src/pages/InventoryPiniaPage.vue:16`）。確定前の値なので Store には入れない。
3. **ある部品の中だけで完結する状態か。** その部品（または部品が使う composable）に置く。例: 編集フォームの入力値 `draft`、削除確認ダイアログの開閉 `confirmingDelete`（`src/features/inventoryEdit/useInventoryEditForm.ts:19-22`）。
4. **他の値から計算できるか。** 置かずに `computed` で作る。例: 検索ボタンを押せるか `disabled`（`src/components/SearchForm.vue:10`）、現在の条件の結果 `current`（`src/stores/inventoryStore.ts:32-34`）。

同じ値を2か所に持つと、片方だけ更新されてずれる。Query 併用版で、検索結果を Query のキャッシュと Pinia の両方に持たない（Pinia は条件だけ持つ）のも同じ理由。詳しくは [状態の持ち場所](../08-poc/vue-search-state-management.md#状態の持ち場所)。

## 3. 親から子へ渡す: props

props は「親が持っている値を、子に読み取り専用で見せる」仕組み。

```ts
// src/components/InventoryResultList.vue:4-12
defineProps<{
  data: InventoryList | null | undefined
  loading: boolean
  errorMessage: string | null
  selectedCode?: string | null
  /** 書き込み中など、行の選択を受け付けないとき true。 */
  selectDisabled?: boolean
}>()
const emit = defineEmits<{ select: [item: InventoryItem] }>()
```

`InventoryResultList` は、結果がどこから来たか（Pinia か TanStack Query か）を知らない。受け取るのは表示に必要な値だけなので、Pinia 単独版と Query 併用版の両方のページで同じ部品を使える。

| ページ | `data` に渡すもの |
| --- | --- |
| `InventoryPiniaPage.vue:41-48` | `current?.data`（Pinia Store の値） |
| `InventoryQueryPage.vue:96-103` | `query.data.value`（TanStack Query の値） |

**子は props を書き換えない。** 値の持ち主は親なので、子が書き換えると「誰が変えたのか」が追えなくなる。Vue も警告を出す。編集したい場合は、`InventoryEditor` のように受け取った値を手元にコピーしてから編集する（`useInventoryEditForm.ts:19` の `draftFrom(item.value)`）。

## 4. 子から親へ知らせる: emits

emits は「子の中で何が起きたか」を親に知らせる仕組み。子はその後どうなるかを決めない。

```vue
<!-- src/components/InventoryResultList.vue:40 -->
<v-btn ... @click="emit('select', item)">編集</v-btn>
```

```vue
<!-- src/pages/InventoryPiniaPage.vue:39 と 47 -->
<SearchForm v-model="input" :busy="..." @search="store.search" />
<InventoryResultList ... @select="edit.select" />
```

- `InventoryResultList` は「この行の編集ボタンが押された」とだけ伝える。編集を始めるか、処理中なので断るかはページ側（`edit.select`）が決める。
- `SearchForm` の `search` イベントを Store の action につなぐのはページの仕事。Pinia 版は `store.search` に、Query 版は `onSearch`（`InventoryQueryPage.vue:72-82`）に配線している。部品は同じままで、つなぎ先だけが違う。

イベント名は「何が起きたか」を表す名前にする（`search`、`select`、`close`）。「何をしてほしいか」（`fetchFromStore` など）にすると、子が親の処理方法を知ってしまう。

## 5. 双方向にしたい値: v-model（defineModel）

入力欄のように「親が値を持ち、子がそれを編集する」場合は `v-model` を使う。`defineModel` は、props の `modelValue` と emits の `update:modelValue` を1つにまとめたもの。

```ts
// src/components/SearchForm.vue:5-15
const model = defineModel<string>({ required: true })
const props = defineProps<{ busy: boolean }>()
const emit = defineEmits<{ search: [productCode: string] }>()

const normalized = computed(() => normalizeProductCode(model.value))
const disabled = computed(() => props.busy || normalized.value === null)

function submit(): void {
  if (disabled.value || normalized.value === null) return
  emit('search', normalized.value)
}
```

`SearchForm` は3つの仕組みを使い分けている良い例。

| 値・通知 | 仕組み | 理由 |
| --- | --- | --- |
| 入力中の商品コード | `v-model` | 親（ページ）が持ち、子が編集する。ページに戻ったとき、親が確定条件を初期値にできる |
| 処理中かどうか `busy` | props | 子は読むだけ。処理中かどうかは親が知っている |
| 検索の確定 | emits `search` | 「確定した」という一度きりの出来事。値の同期ではない |

入力の同期（`v-model`）と、確定の通知（`emit('search')`）を分けているので、入力のたびに検索が走ることがない。

商品コードの正規化（前後の空白の除去）は `src/composables/normalizeProductCode.ts` の1つの関数にまとめ、`SearchForm` と Store の `search` action（`inventoryStore.ts:46`）の両方が使う。部品はボタンの無効化に使い、Store は部品を経由しない呼び出しにも備えて同じ判定をする。同じ関数を使うので判定はずれない。

## 6. emits とロジックの分担: InventoryEditor

`InventoryEditor.vue` は5種類のイベントを持つが、送ってよいかの判断は `.vue` に書かず、composable に任せている。

```ts
// src/components/InventoryEditor.vue:6-20
const props = defineProps<{ item: InventoryItem; busy: boolean; errorMessage: string | null }>()
const emit = defineEmits<{
  replace: [body: InventoryReplace]
  patch: [body: InventoryPatch]
  remove: []
  noChange: []
  close: []
}>()

const form = useInventoryEditForm(toRef(props, 'item'), toRef(props, 'busy'), {
  replace: (body) => emit('replace', body),
  patch: (body) => emit('patch', body),
  remove: () => emit('remove'),
  noChange: () => emit('noChange'),
})
```

- `useInventoryEditForm`（`src/features/inventoryEdit/useInventoryEditForm.ts`）が、入力の検証、PATCH の差分作成、差分なしの判定、削除確認を行う。条件を満たしたときだけ、渡された関数（ここでは `emit`）を呼ぶ。
- `.vue` は「composable の結果を emit につなぐ」だけになる。
- composable は Vue の画面を持たないので、判断の部分を画面なしでテストできる。`tests/editFormValidation.test.ts` は、emit の代わりに `vi.fn()` を渡し、条件を満たしたときだけ呼ばれることを確かめている。

props を composable に渡すときは `toRef(props, 'item')` を使う。`props.item` をそのまま渡すと、その時点の値しか渡らず、親が別の行を渡しても composable は気づかない。

`InventoryEditSection.vue:25` の `:key="edit.selected.value.productCode"` は、別の行を選んだら `InventoryEditor` を作り直すための指定。composable も `watch` で入力を初期化している（`useInventoryEditForm.ts:24-32`）。

## 7. 例外: 操作をまとめたオブジェクトを props で渡す

`InventoryEditSection` は、値とイベントを1つずつ受け取らず、`InventoryEditController` というオブジェクトを1つの props で受け取る。

```ts
// src/components/InventoryEditSection.vue:5
defineProps<{ edit: InventoryEditController }>()
```

```vue
<!-- src/components/InventoryEditSection.vue:23-34（抜粋） -->
<InventoryEditor
  v-if="edit.selected.value"
  :key="edit.selected.value.productCode"
  :item="edit.selected.value"
  :busy="edit.locked.value"
  @replace="edit.replace"
  @patch="edit.patch"
  ...
/>
```

`InventoryEditController`（`src/features/inventoryEdit/editController.ts`）は、選択中の行・処理中かどうか・エラー（`ComputedRef`）と、操作の関数（`replace`・`patch`・`remove` など）をまとめた型。Pinia 版は `usePiniaInventoryEdit`、Query 版は `useQueryInventoryEdit` が同じ型を返す。

| | props・emits で1つずつ渡す（原則） | オブジェクトで渡す（この例外） |
| --- | --- | --- |
| ページの記述 | 値5つとイベント5つを両ページで配線する | `:edit="edit"` の1行 |
| 2つの版の揃え方 | 配線を目で比べる | 同じ型を返すことを TypeScript が確かめる |
| 何が流れているかの見やすさ | 親のテンプレートを見れば分かる | 型定義を開かないと分からない |
| 子と親の結び付き | 子は値と出来事だけを知る | 子が `.value` を読み、親の関数を直接呼ぶ。親の作りに依存する |
| 部品単体の確かめやすさ | 固定値を渡すだけ | `ComputedRef` と関数を揃えた偽物が必要 |

この PoC では、2つの版で同じ編集の口を揃えることを優先した。そのため `InventoryEditSection` は、汎用の部品ではなく「両ページの編集領域を組み立てる部品」として扱っている。内側の `InventoryEditor` は原則どおり props・emits だけで動く。

テンプレートで `edit.selected.value` と `.value` を書いているのは、props で受け取ったオブジェクトの中の ref は自動で中身を取り出されないため。トップレベルの ref（ページの `input` など）はテンプレートで `.value` なしに書ける。

## 8. Store につなぐのはページだけ

部品が `useInventoryStore()` を直接呼ばない理由は3つある。

1. **差し替えられる。** `SearchForm` と `InventoryResultList` は、Pinia 版と Query 版の両方で変更せずに使えている。部品が Pinia Store を直接読んでいたら、Query 版では使えなかった。
2. **データの出入り口が1か所になる。** Store を読み書きするのがページだけなら、「この画面で Store がいつ変わるか」はページを読めば分かる。
3. **部品を固定値で確かめられる。** props に値を渡すだけで表示を確かめられ、Store の準備がいらない。

ページ側では `storeToRefs` で Store の状態を取り出す（`InventoryPiniaPage.vue:13`）。`const { current } = store` と分割すると、リアクティブでなくなる。action（`store.search`）は `storeToRefs` を通さず、Store から直接取り出して使う。

Store の action は「画面をまたいで残る状態」を変える処理に限る。ページ内だけの判断（同じ条件で再検索するかなど）はページや composable に置く。Query 版の `onSearch`（`InventoryQueryPage.vue:72-82`）は、確定条件の保存だけを Store（`inventoryQueryCriteriaStore` の `confirm`）に任せ、再取得するかどうかはページで判断している。

## 9. どこをどう確かめるか

| 確かめたいこと | 置き場所 | このリポジトリのテスト |
| --- | --- | --- |
| 判断・計算（検証、差分、反映） | 純粋な関数 | `tests/inventoryEditLogic.test.ts`、`tests/patchValidation.test.ts` |
| フォームの送信可否と、送るときに呼ぶ処理 | composable（emit の代わりに `vi.fn()` を渡す） | `tests/editFormValidation.test.ts` |
| Store の保持と再検索の扱い | Store とページ | `tests/inventory.pinia.test.ts`、`tests/inventory.query.test.ts` |
| props・emits の配線が画面として動くか | ページ全体 | `tests/inventory.common.test.ts`、`tests/inventoryEdit.test.ts`（`tests/support/mountApp.ts` でアプリ全体を描画） |

現在のテストは、ページ全体を描画して props・emits の配線をまとめて確かめる形が中心で、部品1つに固定の props を渡して emit を確かめるテストはない。部品単体の確かめ方は [Storybook での UI 結合テスト](../06-integration-test/README.md#storybook-で確認する-ui-コンポーネント間の連携) を参照。

## 10. 確認問題

1. 検索結果の並び順を利用者が切り替えられるようにする。並び順は、詳細画面から戻ったときも残したい。どこに置き、`InventoryResultList` にはどう渡すか。
2. `InventoryResultList` に「行を削除」ボタンを付ける。部品の中で `store.deleteItem` を呼ばず、どう実装するか。
3. `SearchForm` が `emit('search')` をやめ、入力が変わるたびに `v-model` の値で親が検索するとしたら、何が困るか。
4. `InventoryEditor` で `toRef(props, 'item')` の代わりに `props.item` を composable に渡すと、どの操作で不具合が出るか。
5. `InventoryEditSection` を原則どおり props・emits に書き直すと、2つのページのテンプレートはどう変わるか。何が得られ、何を失うか。

<details>
<summary>解答の例</summary>

1. 画面をまたいで残すので、画面制御の状態として Store に置く（[ht-store.md](../04-detailed-design/ht-store.md) の画面制御 Store）。ページが Store から読み、並び替えた `data` か、並び順の値を props で渡す。切り替え操作は emits（例: `sort`）でページに知らせ、ページが Store を更新する。
2. 部品は `emit('remove', item)` のように出来事だけを知らせる。ページが受け取り、編集の composable か Store の action につなぐ。確認ダイアログを部品に置くか、ページ側に置くかも決める必要がある。
3. 1文字入力するたびに通信が走る。入力途中の `A0` でも検索してしまう。AC1（入力中は通信しない）を満たせない。「値の同期」と「確定の出来事」は別物で、別の仕組みで扱う。
4. 別の行の編集ボタンを押したとき。composable は最初の行を持ち続けるので、入力の初期化（`watch`）が働かない。この部品では `:key` で作り直しているので表に出にくいが、`:key` を外すと現れる。
5. 両ページに `:item`・`:busy`・`:error-message` と5つのイベントの配線が並ぶ。得られるもの: 何が流れているかが親のテンプレートから分かり、部品を固定値で確かめやすくなる。失うもの: 2つのページで配線を揃える手間と、ずれを型で検出する仕組み。

</details>

## 既存資料とのずれ

[Vue 3・Vuetify 4 のコンポーネント実装方針](../04-detailed-design/ht-vue-components.md) では、画面を `src/views/`、在庫用の部品を `src/components/inventory/` に置くとしている。現在の実装では、画面は `src/pages/`、部品は `src/components/` に直接置いている。どちらに揃えるかは未決で、この資料では実装のパスを使った。
