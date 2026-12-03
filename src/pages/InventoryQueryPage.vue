<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useQueryClient } from '@tanstack/vue-query'
import { toErrorMessage } from '@/api/errors'
import { getListInventoryQueryKey, useListInventory } from '@/api/generated/client/inventory'
import type { InventoryList } from '@/api/generated/client/models'
import InventoryEditSection from '@/components/InventoryEditSection.vue'
import InventoryResultList from '@/components/InventoryResultList.vue'
import SearchForm from '@/components/SearchForm.vue'
import { failureMessage, searchLog, summarizeError, summarizeResult } from '@/debug/searchLog'
import { useQueryInventoryEdit } from '@/features/inventoryEdit/useQueryInventoryEdit'
import { useInventoryQueryCriteriaStore } from '@/stores/inventoryQueryCriteriaStore'

const criteriaStore = useInventoryQueryCriteriaStore()
const { confirmedProductCode } = storeToRefs(criteriaStore)

const input = ref(confirmedProductCode.value ?? '')

const queryClient = useQueryClient()
if (import.meta.env.DEV) {
  // ページ復帰時、Query キャッシュに結果があるときだけ「復元」とログする（useQuery の作成前に確認）。
  if (confirmedProductCode.value !== null) {
    const productCode = confirmedProductCode.value
    const cached = queryClient.getQueryData<InventoryList>(getListInventoryQueryKey({ productCode }))
    if (cached) {
      searchLog('query', 'ページ復帰: Query キャッシュから結果を復元', {
        productCode,
        ...summarizeResult(cached),
      })
    } else {
      searchLog('query', 'ページ復帰: Query キャッシュに結果なし（復元なし）', { productCode })
    }
  }

  // Query 側の取得開始・成否は QueryCache のイベントで追う。fetch は「取得開始」であり、
  // オフライン等で一時停止する場合もあるため、実際の GET は共通 Axios の [HTTP] ログで確認する。
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return
    const [scope, resource, keyParams] = event.query.queryKey as readonly unknown[]
    if (scope !== 'api' || resource !== 'inventory') return
    const productCode = (keyParams as { productCode?: string } | undefined)?.productCode
    switch (event.action.type) {
      case 'fetch':
        searchLog('query', 'Query 取得開始', { productCode })
        break
      case 'success':
        // setQueriesData による手動反映（編集成功後）は取得ではないので出さない。
        if (event.action.manual) break
        searchLog('query', '取得成功 → Query キャッシュに保存', {
          productCode,
          ...summarizeResult(event.action.data as InventoryList | undefined),
        })
        break
      case 'error':
        searchLog('query', failureMessage('キャッシュ', event.query.state.data !== undefined), {
          productCode,
          ...summarizeError(event.action.error),
        })
        break
    }
  })
  onUnmounted(unsubscribe)
}

// キーと取得に同じ確定条件を使う。未確定の間は enabled=false で通信しない。
const params = computed(() => ({ productCode: confirmedProductCode.value ?? '' }))
const query = useListInventory(params, {
  query: { enabled: computed(() => confirmedProductCode.value !== null) },
})

function onSearch(productCode: string): void {
  if (edit.busy.value) return
  if (productCode === confirmedProductCode.value) {
    // 同条件の明示的な再検索だけ refetch。条件変更はキーの変化で取得する。
    searchLog('query', '同条件の再検索（refetch）', { productCode })
    void query.refetch()
    return
  }
  searchLog('query', '検索確定（キー変更で取得）', { productCode })
  criteriaStore.confirm(productCode)
}

const edit = useQueryInventoryEdit(query.data)

const errorMessage = computed(() => (query.error.value ? toErrorMessage(query.error.value) : null))
</script>

<template>
  <section>
    <h1 class="text-h6 mb-2">在庫検索（Pinia + Vue Query 版）</h1>
    <SearchForm v-model="input" :busy="query.isFetching.value || edit.busy.value" @search="onSearch" />
    <p v-if="confirmedProductCode" class="text-caption mt-2" data-testid="criteria">
      検索条件: {{ confirmedProductCode }}
    </p>
    <InventoryResultList
      :data="query.data.value"
      :loading="query.isFetching.value"
      :error-message="errorMessage"
      :selected-code="edit.selected.value?.productCode"
      :select-disabled="edit.locked.value"
      @select="edit.select"
    />
    <InventoryEditSection :edit="edit" />
  </section>
</template>
