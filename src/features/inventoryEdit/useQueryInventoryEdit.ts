import { computed, ref, type Ref } from 'vue'
import { useIsFetching, useIsMutating, useQueryClient } from '@tanstack/vue-query'
import { toApiError, toErrorMessage } from '@/api/errors'
import {
  getDeleteInventoryMutationKey,
  getListInventoryQueryKey,
  getPatchInventoryMutationKey,
  getReplaceInventoryMutationKey,
  useDeleteInventory,
  usePatchInventory,
  useReplaceInventory,
} from '@/api/generated/client/inventory'
import type { InventoryList } from '@/api/generated/client/models'
import { validateDeleteResponse, validatePatchResponse, validateReplaceResponse } from '@/api/inventoryWrite'
import { searchLog, summarizeError } from '@/debug/searchLog'
import { SUCCESS_NOTICE, type InventoryEditController } from './editController'
import { applyItemChanges, changedFields, removeItem } from './inventoryEditLogic'

/**
 * Pinia + Query 版の編集。生成 mutation（useReplaceInventory など）で送信し、
 * 応答を生成 Zod で検証してから、一覧の Query キャッシュすべてに送信した値を反映する。
 */
export function useQueryInventoryEdit(currentList: Ref<InventoryList | undefined>): InventoryEditController {
  const queryClient = useQueryClient()
  const replaceMutation = useReplaceInventory()
  const patchMutation = usePatchInventory()
  const deleteMutation = useDeleteInventory()

  const selectedCode = ref<string | null>(null)
  // mutation の isPending は送信開始から少し遅れて立つため、同じ tick の連打もこのフラグで止める。
  const inFlight = ref(false)
  const error = ref<unknown>(null)
  const notice = ref<string | null>(null)

  const selected = computed(
    () => currentList.value?.items.find((item) => item.productCode === selectedCode.value) ?? null,
  )
  // ページを離れて戻ると useMutation の状態は引き継がれないため、書き込み系の mutation をアプリ全体で数える。
  const writeKeys = new Set<unknown>([
    getReplaceInventoryMutationKey()[0],
    getPatchInventoryMutationKey()[0],
    getDeleteInventoryMutationKey()[0],
  ])
  const writesInProgress = useIsMutating({ predicate: (mutation) => writeKeys.has(mutation.options.mutationKey?.[0]) })

  const busy = computed(
    () =>
      inFlight.value ||
      writesInProgress.value > 0 ||
      replaceMutation.isPending.value ||
      patchMutation.isPending.value ||
      deleteMutation.isPending.value,
  )
  const listsFetching = useIsFetching({ queryKey: getListInventoryQueryKey() })
  const locked = computed(() => busy.value || listsFetching.value > 0)
  const errorMessage = computed(() => (error.value ? toErrorMessage(error.value) : null))

  /** 一覧のキー（['api', 'inventory', ...]）に属するすべてのキャッシュを更新する。 */
  function reflect(update: (list: InventoryList | undefined) => InventoryList | null | undefined): void {
    queryClient.setQueriesData<InventoryList>({ queryKey: getListInventoryQueryKey() }, (list) => update(list) ?? undefined)
  }

  /** 選択を外す（成功時の内部処理）。useIsMutating の追随を待たずに確実に閉じる。 */
  function clearSelection(): void {
    selectedCode.value = null
    error.value = null
  }

  /** 利用者の「閉じる」。書き込み中は受け付けない。 */
  function close(): void {
    if (busy.value) return
    clearSelection()
  }

  /** 書き込みを1件だけ実行する。対象は開始時に選択中の行に固定する。 */
  async function run(request: (productCode: string) => Promise<void>, message: string): Promise<void> {
    const productCode = selectedCode.value
    if (locked.value || productCode === null) return
    inFlight.value = true
    error.value = null
    try {
      await request(productCode)
      searchLog('query', '編集成功 → 送信した値を Query キャッシュに反映', { productCode })
      clearSelection()
      notice.value = message
    } catch (caught) {
      error.value = toApiError(caught)
      searchLog('query', '編集失敗（キャッシュは変更しない）', { productCode, ...summarizeError(error.value) })
    } finally {
      inFlight.value = false
    }
  }

  return {
    selected,
    busy,
    locked,
    errorMessage,
    notice,
    select(item) {
      if (locked.value) return
      selectedCode.value = item.productCode
      error.value = null
      notice.value = null
    },
    close,
    replace: (body) =>
      run(async (productCode) => {
        searchLog('query', '全更新 PUT（生成 mutation）', { productCode })
        validateReplaceResponse(await replaceMutation.mutateAsync({ productCode, data: body }))
        reflect((list) => applyItemChanges(list, productCode, body))
      }, SUCCESS_NOTICE.replace),
    patch: (body) =>
      run(async (productCode) => {
        searchLog('query', '一部更新 PATCH（生成 mutation）', { productCode, fields: changedFields(body) })
        validatePatchResponse(await patchMutation.mutateAsync({ productCode, data: body }))
        reflect((list) => applyItemChanges(list, productCode, body))
      }, SUCCESS_NOTICE.patch),
    remove: () =>
      run(async (productCode) => {
        searchLog('query', '削除 DELETE（生成 mutation）', { productCode })
        validateDeleteResponse(await deleteMutation.mutateAsync({ productCode }))
        reflect((list) => removeItem(list, productCode))
      }, SUCCESS_NOTICE.remove),
    noChange: () => searchLog('query', '一部更新: 差分なし（送信しない）', { productCode: selectedCode.value }),
  }
}
