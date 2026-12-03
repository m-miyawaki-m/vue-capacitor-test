<script setup lang="ts">
import type { InventoryItem, InventoryList } from '@/api/generated/client/models'

defineProps<{
  data: InventoryList | null | undefined
  loading: boolean
  errorMessage: string | null
  selectedCode?: string | null
  /** 書き込み中など、行の選択を受け付けないとき true。 */
  selectDisabled?: boolean
}>()
const emit = defineEmits<{ select: [item: InventoryItem] }>()
</script>

<template>
  <div>
    <v-progress-linear v-if="loading" indeterminate data-testid="loading" />
    <v-alert v-if="errorMessage" type="error" variant="tonal" class="my-2" data-testid="error">
      {{ errorMessage }}
    </v-alert>
    <template v-if="data">
      <p v-if="data.items.length === 0" data-testid="empty">0件</p>
      <v-list v-else data-testid="results">
        <v-list-item
          v-for="item in data.items"
          :key="item.productCode"
          :title="item.productName"
          :subtitle="item.productCode"
          :active="item.productCode === selectedCode"
          data-testid="result-item"
        >
          <template #append>
            <span data-testid="quantity">在庫 {{ item.quantity }}</span>
            <v-btn
              size="small"
              variant="text"
              class="ml-2"
              :disabled="selectDisabled"
              :data-testid="`select-${item.productCode}`"
              @click="emit('select', item)"
            >
              編集
            </v-btn>
          </template>
        </v-list-item>
      </v-list>
    </template>
  </div>
</template>
