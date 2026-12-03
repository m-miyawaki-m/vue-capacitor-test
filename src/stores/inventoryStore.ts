import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { listInventory } from '@/api/generated/client/inventory'
import type { InventoryList, InventoryPatch, InventoryReplace } from '@/api/generated/client/models'
import { deleteInventoryItem, patchInventoryItem, replaceInventoryItem } from '@/api/inventoryWrite'
import { normalizeProductCode } from '@/composables/normalizeProductCode'
import { failureMessage, searchLog, summarizeError, summarizeResult } from '@/debug/searchLog'
import { applyItemChanges, changedFields, removeItem } from '@/features/inventoryEdit/inventoryEditLogic'

/** 編集操作（PUT・PATCH・DELETE）の状態。対象の商品コードごとに1件だけ扱う。 */
export interface InventoryEditState {
  productCode: string | null
  pending: boolean
  error: unknown
}

export interface InventoryEntry {
  data: InventoryList | null
  loading: boolean
  error: unknown
}

/** Pinia 単独版：検証済み結果・取得中・エラーを確定条件ごとに保持する。 */
export const useInventoryStore = defineStore('inventory-pinia', () => {
  const lastCriteria = ref<string | null>(null)
  // 商品コードは任意の文字列（constructor・__proto__ なども有効）なので、
  // 継承プロパティを拾う通常オブジェクトではなく Map で条件ごとに保持する。
  const entries = ref(new Map<string, InventoryEntry>())

  const edit = ref<InventoryEditState>({ productCode: null, pending: false, error: null })

  const current = computed<InventoryEntry | null>(() =>
    lastCriteria.value === null ? null : (entries.value.get(lastCriteria.value) ?? null),
  )

  function entryFor(productCode: string): InventoryEntry {
    if (!entries.value.has(productCode)) {
      entries.value.set(productCode, { data: null, loading: false, error: null })
    }
    // Map から取り直し、リアクティブなプロキシ経由で更新する。
    return entries.value.get(productCode)!
  }

  /** 検索を確定する。空白のみなら通信しない。同条件の取得中は重ねて送らない。 */
  async function search(input: string): Promise<void> {
    const productCode = normalizeProductCode(input)
    if (productCode === null) return
    // 書き込み中は検索しない（反映先の結果が入れ替わるのを防ぐ）。
    if (edit.value.pending) return
    const sameCondition = productCode === lastCriteria.value
    lastCriteria.value = productCode

    const entry = entryFor(productCode)
    if (entry.loading) return
    searchLog('pinia', sameCondition ? '同条件の再検索' : '検索確定', { productCode })
    entry.loading = true
    entry.error = null
    try {
      // 完了時もリクエスト開始時の条件キー（productCode）へ反映する。
      searchLog('pinia', 'Store action 取得開始', { productCode })
      entry.data = await listInventory({ productCode })
      searchLog('pinia', '取得成功 → Pinia Store に保存', { productCode, ...summarizeResult(entry.data) })
    } catch (error) {
      entry.error = error
      if (import.meta.env.DEV) {
        searchLog('pinia', failureMessage('Store', entry.data !== null), { productCode, ...summarizeError(error) })
      }
    } finally {
      entry.loading = false
    }
  }

  /** 保持しているすべての条件の結果に、同じ商品コードの変更を反映する。 */
  function reflect(update: (list: InventoryList | null) => InventoryList | null | undefined): void {
    for (const entry of entries.value.values()) entry.data = update(entry.data) ?? null
  }

  /** 編集操作の共通処理。成功したときだけ反映し、失敗時は結果と編集中の値を残す。 */
  async function runEdit(productCode: string, request: () => Promise<void>, onSuccess: () => void): Promise<boolean> {
    if (edit.value.pending) return false
    edit.value = { productCode, pending: true, error: null }
    try {
      await request()
      onSuccess()
      searchLog('pinia', '編集成功 → 送信した値を Pinia Store に反映', { productCode })
      return true
    } catch (error) {
      edit.value.error = error
      searchLog('pinia', '編集失敗（Store の結果は変更しない）', { productCode, ...summarizeError(error) })
      return false
    } finally {
      edit.value.pending = false
    }
  }

  /** 全更新（PUT）。HTTP 成功後、送信した商品名・数量を反映する。 */
  function replaceItem(productCode: string, body: InventoryReplace): Promise<boolean> {
    searchLog('pinia', '全更新 PUT', { productCode })
    return runEdit(
      productCode,
      async () => void (await replaceInventoryItem(productCode, body)),
      () => reflect((list) => applyItemChanges(list, productCode, body)),
    )
  }

  /** 一部更新（PATCH）。変更した項目だけを送り、成功後にその項目だけ反映する。 */
  function patchItem(productCode: string, body: InventoryPatch): Promise<boolean> {
    searchLog('pinia', '一部更新 PATCH', { productCode, fields: changedFields(body) })
    return runEdit(
      productCode,
      async () => void (await patchInventoryItem(productCode, body)),
      () => reflect((list) => applyItemChanges(list, productCode, body)),
    )
  }

  /** 削除（DELETE）。成功後、すべての結果から行を除く。 */
  function deleteItem(productCode: string): Promise<boolean> {
    searchLog('pinia', '削除 DELETE', { productCode })
    return runEdit(
      productCode,
      () => deleteInventoryItem(productCode),
      () => reflect((list) => removeItem(list, productCode)),
    )
  }

  /** 編集状態を初期化する。書き込み中は何もしない（pending を消さない）。 */
  function resetEdit(productCode: string | null = null): void {
    if (edit.value.pending) return
    edit.value = { productCode, pending: false, error: null }
  }

  return { lastCriteria, entries, current, search, edit, replaceItem, patchItem, deleteItem, resetEdit }
})
