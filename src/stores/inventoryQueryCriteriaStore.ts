import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Query 併用版：ページに戻ったときに使う確定条件だけを保持する。結果は Query キャッシュが持つ。 */
export const useInventoryQueryCriteriaStore = defineStore('inventory-query-criteria', () => {
  const confirmedProductCode = ref<string | null>(null)

  function confirm(productCode: string): void {
    confirmedProductCode.value = productCode
  }

  return { confirmedProductCode, confirm }
})
