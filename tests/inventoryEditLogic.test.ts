import { describe, expect, it } from 'vitest'
import {
  applyItemChanges,
  buildPatchBody,
  buildReplaceBody,
  draftFrom,
  parseQuantity,
  removeItem,
  validateDraft,
} from '@/features/inventoryEdit/inventoryEditLogic'

const item = { productCode: 'A001', productName: 'ボールペン 黒', quantity: 120 }

describe('数量の解析', () => {
  it.each([
    ['0', 0],
    ['120', 120],
    [' 7 ', 7],
  ])('%s → %s', (input, expected) => expect(parseQuantity(input)).toBe(expected))

  it.each(['', ' ', '-1', '1.5', '1e3', 'abc', '99999999999999999999'])('%s は不可', (input) =>
    expect(parseQuantity(input)).toBeNull(),
  )
})

describe('入力の検証', () => {
  it('空の商品名と非整数の数量はエラー', () => {
    expect(validateDraft({ productName: '', quantity: '-1' }, item)).toEqual({
      productName: '商品名を入力してください',
      quantity: '数量は0以上の整数で入力してください',
    })
  })

  it('空白だけの商品名への変更はエラー。元から空白だけの値を未編集で残すのは可', () => {
    expect(validateDraft({ productName: '   ', quantity: '1' }, item).productName).toBe('空白だけの商品名にはできません')
    const blankName = { ...item, productName: '  ' }
    expect(validateDraft(draftFrom(blankName), blankName)).toEqual({})
  })
})

describe('送信本文の生成', () => {
  it('全更新は両項目を表記どおりに送る', () => {
    expect(buildReplaceBody({ productName: ' 新しい名前 ', quantity: '5' })).toEqual({ productName: ' 新しい名前 ', quantity: 5 })
  })

  it('一部更新は変わった項目だけ。差分なしは null', () => {
    expect(buildPatchBody(item, { productName: 'ボールペン 黒', quantity: '80' })).toEqual({ quantity: 80 })
    expect(buildPatchBody(item, { productName: '赤', quantity: '120' })).toEqual({ productName: '赤' })
    expect(buildPatchBody(item, { productName: '赤', quantity: '0' })).toEqual({ productName: '赤', quantity: 0 })
    expect(buildPatchBody(item, draftFrom(item))).toBeNull()
    expect(buildPatchBody(item, { productName: 'ボールペン 黒', quantity: ' 120 ' })).toBeNull()
  })

  it.each([' 前後に空白 ', '末尾空白 ', '  '])('元の商品名 "%s" は未編集なら差分なし（無通信）', (name) => {
    const original = { ...item, productName: name }
    expect(validateDraft(draftFrom(original), original)).toEqual({})
    expect(buildPatchBody(original, draftFrom(original))).toBeNull()
  })

  it('前後の空白だけを変えた場合は表記の変更として送る', () => {
    expect(buildPatchBody(item, { productName: 'ボールペン 黒 ', quantity: '120' })).toEqual({ productName: 'ボールペン 黒 ' })
  })
})

describe('一覧への反映', () => {
  const list = { items: [item, { productCode: 'A001-R', productName: '赤', quantity: 45 }] }

  it('同じ商品コードの行だけ送信した値で更新し、元の一覧は変更しない', () => {
    const next = applyItemChanges(list, 'A001', { quantity: 80 })
    expect(next?.items).toEqual([{ ...item, quantity: 80 }, list.items[1]])
    expect(list.items[0]?.quantity).toBe(120)
  })

  it('対象がない・一覧がないときはそのまま返す', () => {
    expect(applyItemChanges(list, 'Z999', { quantity: 1 })).toBe(list)
    expect(applyItemChanges(null, 'A001', { quantity: 1 })).toBeNull()
    expect(removeItem(undefined, 'A001')).toBeUndefined()
  })

  it('削除は行を除く', () => {
    expect(removeItem(list, 'A001')?.items.map((i) => i.productCode)).toEqual(['A001-R'])
  })
})
