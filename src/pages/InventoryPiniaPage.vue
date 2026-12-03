<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { toErrorMessage } from '@/api/errors'
import InventoryEditSection from '@/components/InventoryEditSection.vue'
import InventoryResultList from '@/components/InventoryResultList.vue'
import SearchForm from '@/components/SearchForm.vue'
import { searchLog, summarizeResult } from '@/debug/searchLog'
import { usePiniaInventoryEdit } from '@/features/inventoryEdit/usePiniaInventoryEdit'
import { useInventoryStore } from '@/stores/inventoryStore'

const store = useInventoryStore()
const { current, lastCriteria } = storeToRefs(store)

// 入力途中の値はページ内に持つ。ページに戻ったら最後に確定した条件を初期値にする。
const input = ref(lastCriteria.value ?? '')

// ページ復帰時、Store に結果が残っているときだけ「復元」とログする。
if (lastCriteria.value !== null) {
  const restored = current.value?.data
  if (restored) {
    searchLog('pinia', 'ページ復帰: Pinia Store から結果を復元', {
      productCode: lastCriteria.value,
      ...summarizeResult(restored),
    })
  } else {
    searchLog('pinia', 'ページ復帰: Pinia Store に結果なし（復元なし）', { productCode: lastCriteria.value })
  }
}

const edit = usePiniaInventoryEdit()

const errorMessage = computed(() => (current.value?.error ? toErrorMessage(current.value.error) : null))
</script>

<template>
  <section>
    <h1 class="text-h6 mb-2">在庫検索（Pinia 単独版）</h1>
    <SearchForm v-model="input" :busy="(current?.loading ?? false) || edit.busy.value" @search="store.search" />
    <p v-if="lastCriteria" class="text-caption mt-2" data-testid="criteria">検索条件: {{ lastCriteria }}</p>
    <InventoryResultList
      :data="current?.data"
      :loading="current?.loading ?? false"
      :error-message="errorMessage"
      :selected-code="edit.selected.value?.productCode"
      :select-disabled="edit.locked.value"
      @select="edit.select"
    />
    <InventoryEditSection :edit="edit" />
  </section>
</template>
