import { computed, ref, watch, type Ref } from 'vue'
import type { InventoryItem, InventoryPatch, InventoryReplace } from '@/api/generated/client/models'
import { NO_CHANGE_NOTICE } from './editController'
import { validatePatchBody } from './patchValidation'
import { buildPatchBody, buildReplaceBody, draftFrom, hasErrors, validateDraft, type InventoryDraft } from './inventoryEditLogic'

export interface EditFormHandlers {
  replace(body: InventoryReplace): void
  patch(body: InventoryPatch): void
  remove(): void
  noChange(): void
}

/**
 * 編集コンポーネントのフォーム操作。選択した行が変わったときだけ入力値を初期化し、
 * 送信に失敗しても編集中の値を残す。
 */
export function useInventoryEditForm(item: Ref<InventoryItem>, busy: Ref<boolean>, handlers: EditFormHandlers) {
  const draft = ref<InventoryDraft>(draftFrom(item.value))
  const original = ref<InventoryItem>({ ...item.value })
  const notice = ref<string | null>(null)
  const confirmingDelete = ref(false)

  watch(
    () => item.value.productCode,
    () => {
      draft.value = draftFrom(item.value)
      original.value = { ...item.value }
      notice.value = null
      confirmingDelete.value = false
    },
  )

  const errors = computed(() => validateDraft(draft.value, original.value))
  const invalid = computed(() => hasErrors(errors.value))

  function submitReplace(): void {
    if (busy.value || invalid.value) return
    notice.value = null
    handlers.replace(buildReplaceBody(draft.value))
  }

  function submitPatch(): void {
    if (busy.value || invalid.value) return
    const body = buildPatchBody(original.value, draft.value)
    if (body === null) {
      notice.value = NO_CHANGE_NOTICE
      handlers.noChange()
      return
    }
    // 送信前に契約（生成 Zod）で1件分の本文を検証し、通らなければ送らない。
    const checked = validatePatchBody(body)
    if (!checked.ok) {
      notice.value = `送信できません: ${checked.issues.map((issue) => issue.message).join(' / ')}`
      return
    }
    notice.value = null
    handlers.patch(checked.value)
  }

  function askDelete(): void {
    if (busy.value) return
    confirmingDelete.value = true
  }

  function cancelDelete(): void {
    confirmingDelete.value = false
  }

  /** 確認後に1回だけ削除を送る。確認を閉じた後や書き込み中の連打は無視する。 */
  function confirmDelete(): void {
    if (!confirmingDelete.value || busy.value) return
    confirmingDelete.value = false
    handlers.remove()
  }

  return { draft, errors, invalid, notice, confirmingDelete, submitReplace, submitPatch, askDelete, cancelDelete, confirmDelete }
}
