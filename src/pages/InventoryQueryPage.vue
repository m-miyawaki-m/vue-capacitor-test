<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { toErrorMessage } from '@/api/errors'
import { useListInventory } from '@/api/generated/client/inventory'
import InventoryResultList from '@/components/InventoryResultList.vue'
import SearchForm from '@/components/SearchForm.vue'
import { useInventoryQueryCriteriaStore } from '@/stores/inventoryQueryCriteriaStore'

const criteriaStore = useInventoryQueryCriteriaStore()
const { confirmedProductCode } = storeToRefs(criteriaStore)

const input = ref(confirmedProductCode.value ?? '')

// キーと取得に同じ確定条件を使う。未確定の間は enabled=false で通信しない。
const params = computed(() => ({ productCode: confirmedProductCode.value ?? '' }))
const query = useListInventory(params, {
  query: { enabled: computed(() => confirmedProductCode.value !== null) },
})

function onSearch(productCode: string): void {
  if (productCode === confirmedProductCode.value) {
    // 同条件の明示的な再検索だけ refetch。条件変更はキーの変化で取得する。
    void query.refetch()
    return
  }
  criteriaStore.confirm(productCode)
}

const errorMessage = computed(() => (query.error.value ? toErrorMessage(query.error.value) : null))
</script>

<template>
  <section>
    <h1 class="text-h6 mb-2">在庫検索（Pinia + Vue Query 版）</h1>
    <SearchForm v-model="input" :busy="query.isFetching.value" @search="onSearch" />
    <p v-if="confirmedProductCode" class="text-caption mt-2" data-testid="criteria">
      検索条件: {{ confirmedProductCode }}
    </p>
    <InventoryResultList
      :data="query.data.value"
      :loading="query.isFetching.value"
      :error-message="errorMessage"
    />
  </section>
</template>
