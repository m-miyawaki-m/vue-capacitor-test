import { computed, ref } from 'vue'
import { toErrorMessage } from '@/api/errors'
import { searchLog } from '@/debug/searchLog'
import { useInventoryStore } from '@/stores/inventoryStore'
import { SUCCESS_NOTICE, type InventoryEditController } from './editController'

/** Pinia 単独版の編集。Store action が生成 Axios 関数を呼び、成功後に Store の結果へ反映する。 */
export function usePiniaInventoryEdit(): InventoryEditController {
  const store = useInventoryStore()
  const selectedCode = ref<string | null>(null)
  const notice = ref<string | null>(null)

  const selected = computed(
    () => store.current?.data?.items.find((item) => item.productCode === selectedCode.value) ?? null,
  )
  const busy = computed(() => store.edit.pending)
  const searching = computed(() => [...store.entries.values()].some((entry) => entry.loading))
  const locked = computed(() => busy.value || searching.value)
  const errorMessage = computed(() =>
    store.edit.error && store.edit.productCode === selectedCode.value ? toErrorMessage(store.edit.error) : null,
  )

  function select(item: { productCode: string }): void {
    if (locked.value) return
    selectedCode.value = item.productCode
    notice.value = null
    store.resetEdit(item.productCode)
  }

  /** 選択を外す（成功時の内部処理。利用者の操作ガードは通さない）。 */
  function clearSelection(): void {
    selectedCode.value = null
    store.resetEdit()
  }

  /** 利用者の「閉じる」。書き込み中は受け付けない。 */
  function close(): void {
    if (busy.value) return
    clearSelection()
  }

  /** 書き込みを1件だけ実行する。対象はこのとき選択中の行に固定する。 */
  async function run(action: (productCode: string) => Promise<boolean>, message: string): Promise<void> {
    const productCode = selectedCode.value
    if (locked.value || productCode === null) return
    const ok = await action(productCode)
    // 完了時に別の行を選んでいたら閉じない（書き込み中は選択を変えられないが念のため）。
    if (!ok || selectedCode.value !== productCode) return
    clearSelection()
    notice.value = message
  }

  return {
    selected,
    busy,
    locked,
    errorMessage,
    notice,
    select,
    close,
    replace: (body) => run((code) => store.replaceItem(code, body), SUCCESS_NOTICE.replace),
    patch: (body) => run((code) => store.patchItem(code, body), SUCCESS_NOTICE.patch),
    remove: () => run((code) => store.deleteItem(code), SUCCESS_NOTICE.remove),
    noChange: () => searchLog('pinia', '一部更新: 差分なし（送信しない）', { productCode: selectedCode.value }),
  }
}

