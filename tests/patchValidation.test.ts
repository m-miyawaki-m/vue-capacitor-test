import { describe, expect, it } from 'vitest'
import { validatePatchBody, validatePendingPatches } from '@/features/inventoryEdit/patchValidation'

describe('validatePatchBody（1件）', () => {
  it.each([{ quantity: 12 }, { productName: 'ボールペン 青' }, { productName: ' 前後空白 ', quantity: 0 }])(
    '正常: %j',
    (body) => expect(validatePatchBody(body)).toEqual({ ok: true, value: body }),
  )

  it.each([
    ['空差分', {}],
    ['本文が null', null],
    ['null の項目', { quantity: null }],
    ['未知キー', { quantity: 1, memo: 'x' }],
    ['商品コードの変更', { productCode: 'Z999' }],
    ['負の数量', { quantity: -1 }],
    ['小数の数量', { quantity: 1.5 }],
    ['空の商品名', { productName: '' }],
  ])('%s は不可', (_name, body) => {
    const result = validatePatchBody(body)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.issues.length).toBeGreaterThan(0)
  })

  it('不正値は項目のパスで分かる', () => {
    const result = validatePatchBody({ quantity: -1 })
    expect(!result.ok && result.issues.map((issue) => issue.path)).toContainEqual(['quantity'])
  })
})

describe('validatePendingPatches（未送信差分の配列）', () => {
  it('正常な配列はそのまま返す', () => {
    const input = [
      { productCode: 'A001', changes: { quantity: 12 } },
      { productCode: 'A001-R', changes: { productName: '赤', quantity: 0 } },
    ]
    expect(validatePendingPatches(input)).toEqual({ ok: true, value: input })
  })

  it.each([
    ['空配列', []],
    ['配列でない', { productCode: 'A001', changes: { quantity: 1 } }],
  ])('%s は不可', (_name, input) => {
    expect(validatePendingPatches(input).ok).toBe(false)
  })

  it('不正な行は行番号・商品コード・項目のパスで特定できる', () => {
    const result = validatePendingPatches([
      { productCode: 'A001', changes: { quantity: 12 } },
      { productCode: 'A002', changes: { quantity: -1 } },
      { productCode: 'A003', changes: {} },
      { productCode: '..', changes: { quantity: 1 } },
      { productCode: 'A005', changes: { quantity: 1 }, memo: 'x' },
    ])
    expect(result.ok).toBe(false)
    if (result.ok) return
    const rows = result.issues.map(({ index, productCode }) => ({ index, productCode }))
    expect(rows).toContainEqual({ index: 1, productCode: 'A002' })
    expect(rows).toContainEqual({ index: 2, productCode: 'A003' })
    expect(rows).toContainEqual({ index: 3, productCode: '..' })
    expect(rows).toContainEqual({ index: 4, productCode: 'A005' })
    expect(rows.some((row) => row.index === 0)).toBe(false)
    expect(result.issues.find((issue) => issue.index === 1)?.path).toEqual([1, 'changes', 'quantity'])
  })

  it('商品コードの重複は2件目以降の行で拒否する', () => {
    const result = validatePendingPatches([
      { productCode: 'A001', changes: { quantity: 1 } },
      { productCode: 'B001', changes: { quantity: 2 } },
      { productCode: 'A001', changes: { productName: '別名' } },
    ])
    expect(result).toEqual({
      ok: false,
      issues: [
        {
          index: 2,
          productCode: 'A001',
          path: [2, 'productCode'],
          message: '商品コード A001 が重複しています（0 行目と同じ）',
        },
      ],
    })
  })
})
