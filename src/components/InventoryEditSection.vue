<script setup lang="ts">
import type { InventoryEditController } from '@/features/inventoryEdit/editController'
import InventoryEditor from './InventoryEditor.vue'

defineProps<{ edit: InventoryEditController }>()
</script>

<template>
  <div>
    <v-alert type="info" variant="tonal" density="compact" class="mt-4" data-testid="prism-note">
      モック（Prism）は固定応答のため、更新・削除の成功後は送信した値を画面側で反映しています。再検索すると固定データに戻ります。
    </v-alert>
    <v-alert
      v-if="edit.notice.value"
      type="success"
      variant="tonal"
      density="compact"
      class="mt-2"
      data-testid="edit-success"
    >
      {{ edit.notice.value }}
    </v-alert>
    <InventoryEditor
      v-if="edit.selected.value"
      :key="edit.selected.value.productCode"
      :item="edit.selected.value"
      :busy="edit.locked.value"
      :error-message="edit.errorMessage.value"
      @replace="edit.replace"
      @patch="edit.patch"
      @remove="edit.remove"
      @no-change="edit.noChange"
      @close="edit.close"
    />
  </div>
</template>
