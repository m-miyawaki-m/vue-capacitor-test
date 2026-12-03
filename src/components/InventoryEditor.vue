<script setup lang="ts">
import { toRef } from 'vue'
import type { InventoryItem, InventoryPatch, InventoryReplace } from '@/api/generated/client/models'
import { useInventoryEditForm } from '@/features/inventoryEdit/useInventoryEditForm'

const props = defineProps<{ item: InventoryItem; busy: boolean; errorMessage: string | null }>()
const emit = defineEmits<{
  replace: [body: InventoryReplace]
  patch: [body: InventoryPatch]
  remove: []
  noChange: []
  close: []
}>()

const form = useInventoryEditForm(toRef(props, 'item'), toRef(props, 'busy'), {
  replace: (body) => emit('replace', body),
  patch: (body) => emit('patch', body),
  remove: () => emit('remove'),
  noChange: () => emit('noChange'),
})
const { draft, errors, invalid, notice, confirmingDelete } = form
</script>

<template>
  <v-card variant="outlined" class="mt-4" data-testid="editor">
    <v-card-title class="text-subtitle-1">編集: {{ item.productCode }}</v-card-title>
    <v-card-text>
      <v-text-field
        v-model="draft.productName"
        label="商品名"
        :error-messages="errors.productName"
        :disabled="busy"
        data-testid="edit-name"
      />
      <v-text-field
        v-model="draft.quantity"
        label="数量"
        inputmode="numeric"
        :error-messages="errors.quantity"
        :disabled="busy"
        data-testid="edit-quantity"
      />
      <v-alert v-if="errorMessage" type="error" variant="tonal" density="compact" data-testid="edit-error">
        {{ errorMessage }}（元の結果と編集中の値を保持しています）
      </v-alert>
      <v-alert v-if="notice" type="info" variant="tonal" density="compact" data-testid="edit-notice">
        {{ notice }}
      </v-alert>
    </v-card-text>
    <v-card-actions>
      <v-btn color="primary" :disabled="busy || invalid" data-testid="edit-replace" @click="form.submitReplace">
        全更新（PUT）
      </v-btn>
      <v-btn color="primary" variant="tonal" :disabled="busy || invalid" data-testid="edit-patch" @click="form.submitPatch">
        一部更新（PATCH）
      </v-btn>
      <v-btn color="error" variant="text" :disabled="busy" data-testid="edit-delete" @click="form.askDelete">削除</v-btn>
      <v-spacer />
      <v-btn variant="text" :disabled="busy" data-testid="edit-close" @click="emit('close')">閉じる</v-btn>
    </v-card-actions>

    <v-dialog v-model="confirmingDelete" max-width="360">
      <v-card data-testid="delete-confirm">
        <v-card-text>{{ item.productCode }}（{{ item.productName }}）を削除しますか？</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" data-testid="delete-cancel" @click="form.cancelDelete">キャンセル</v-btn>
          <v-btn color="error" :disabled="busy" data-testid="delete-ok" @click="form.confirmDelete">削除する</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>
