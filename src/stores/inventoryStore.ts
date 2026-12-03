import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { listInventory } from '@/api/generated/client/inventory'
import type { InventoryList } from '@/api/generated/client/models'
import { normalizeProductCode } from '@/composables/normalizeProductCode'
import { failureMessage, searchLog, summarizeError, summarizeResult } from '@/debug/searchLog'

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

  return { lastCriteria, entries, current, search }
})
