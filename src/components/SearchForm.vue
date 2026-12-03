<script setup lang="ts">
import { computed } from 'vue'
import { normalizeProductCode } from '@/composables/normalizeProductCode'

const model = defineModel<string>({ required: true })
const props = defineProps<{ busy: boolean }>()
const emit = defineEmits<{ search: [productCode: string] }>()

const normalized = computed(() => normalizeProductCode(model.value))
const disabled = computed(() => props.busy || normalized.value === null)

function submit(): void {
  if (disabled.value || normalized.value === null) return
  emit('search', normalized.value)
}
</script>

<template>
  <v-form class="d-flex ga-2 align-center" @submit.prevent="submit">
    <v-text-field
      v-model="model"
      label="商品コード"
      hide-details
      density="compact"
      data-testid="product-code"
    />
    <v-btn type="submit" color="primary" :disabled="disabled" :loading="busy" data-testid="search">
      検索
    </v-btn>
  </v-form>
</template>
