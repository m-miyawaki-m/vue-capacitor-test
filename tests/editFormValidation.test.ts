import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useInventoryEditForm } from '@/features/inventoryEdit/useInventoryEditForm'

const validation = vi.hoisted(() => ({ fail: false }))

vi.mock('@/features/inventoryEdit/patchValidation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/inventoryEdit/patchValidation')>()
  return {
    ...actual,
    validatePatchBody: (body: unknown) =>
      validation.fail ? { ok: false, issues: [{ path: ['quantity'], message: '契約違反' }] } : actual.validatePatchBody(body),
  }
})

function setup() {
  const handlers = { replace: vi.fn(), patch: vi.fn(), remove: vi.fn(), noChange: vi.fn() }
  const form = useInventoryEditForm(
    ref({ productCode: 'A001', productName: 'ボールペン 黒', quantity: 120 }),
    ref(false),
    handlers,
  )
  form.draft.value.quantity = '12'
  return { form, handlers }
}

describe('共通フォームの送信前検証', () => {
  it('1件の検証を通った本文だけを送る', () => {
    validation.fail = false
    const { form, handlers } = setup()
    form.submitPatch()
    expect(handlers.patch).toHaveBeenCalledWith({ quantity: 12 })
  })

  it('検証に失敗したら送らず理由を表示する', () => {
    validation.fail = true
    const { form, handlers } = setup()
    form.submitPatch()
    expect(handlers.patch).not.toHaveBeenCalled()
    expect(form.notice.value).toBe('送信できません: 契約違反')
  })
})
