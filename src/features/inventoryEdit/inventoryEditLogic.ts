import type { InventoryItem, InventoryList, InventoryPatch, InventoryReplace } from '@/api/generated/client/models'

/** 編集フォームの入力値。数量は入力欄の文字列のまま持つ。 */
export interface InventoryDraft {
  productName: string
  quantity: string
}

export interface DraftErrors {
  productName?: string
  quantity?: string
}

export function draftFrom(item: InventoryItem): InventoryDraft {
  return { productName: item.productName, quantity: String(item.quantity) }
}

/** 非負整数だけを数量として受け付ける（空・小数・負数・指数表記は不可）。 */
export function parseQuantity(input: string): number | null {
  const text = input.trim()
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  return Number.isSafeInteger(value) ? value : null
}

/**
 * 入力値の検証。商品名は表記を変えずに扱う（前後の空白も契約上有効なため trim しない）。
 * 空文字は不可。空白だけの商品名は、元の値から変えた場合だけ不可とし、受け取った値は未編集なら通す。
 */
export function validateDraft(draft: InventoryDraft, original: InventoryItem): DraftErrors {
  const errors: DraftErrors = {}
  if (draft.productName.length === 0) {
    errors.productName = '商品名を入力してください'
  } else if (draft.productName.trim().length === 0 && draft.productName !== original.productName) {
    errors.productName = '空白だけの商品名にはできません'
  }
  if (parseQuantity(draft.quantity) === null) errors.quantity = '数量は0以上の整数で入力してください'
  return errors
}

export const hasErrors = (errors: DraftErrors) => Object.keys(errors).length > 0

/** 全更新（PUT）の本文。商品名・数量の両方を送る。検証済みの入力を前提とする。 */
export function buildReplaceBody(draft: InventoryDraft): InventoryReplace {
  const quantity = parseQuantity(draft.quantity)
  if (quantity === null) throw new Error('invalid quantity')
  return { productName: draft.productName, quantity }
}

/**
 * 一部更新（PATCH）の本文。元の値と比べて変わった項目だけを入れる。差分がなければ null（送信しない）。
 * 商品名は正規化せず表記どおりに比べるので、前後に空白がある値も未編集なら差分なしになる。
 */
export function buildPatchBody(original: InventoryItem, draft: InventoryDraft): InventoryPatch | null {
  const next = buildReplaceBody(draft)
  const nameChanged = next.productName !== original.productName
  const quantityChanged = next.quantity !== original.quantity
  if (nameChanged && quantityChanged) return { productName: next.productName, quantity: next.quantity }
  if (nameChanged) return { productName: next.productName }
  if (quantityChanged) return { quantity: next.quantity }
  return null
}

/**
 * 一覧中の同じ商品コードの行に、送信済みの値を反映する。
 * Prism は固定応答で入力を反映しないため、この PoC では応答ではなく送信した値を使う。
 */
export function applyItemChanges(
  list: InventoryList | null | undefined,
  productCode: string,
  changes: Partial<Pick<InventoryItem, 'productName' | 'quantity'>>,
): InventoryList | null | undefined {
  if (!list || !list.items.some((item) => item.productCode === productCode)) return list
  return {
    ...list,
    items: list.items.map((item) => (item.productCode === productCode ? { ...item, ...changes } : item)),
  }
}

/** 一覧から削除した商品コードの行を除く。 */
export function removeItem(list: InventoryList | null | undefined, productCode: string): InventoryList | null | undefined {
  if (!list || !list.items.some((item) => item.productCode === productCode)) return list
  return { ...list, items: list.items.filter((item) => item.productCode !== productCode) }
}

export function changedFields(patch: InventoryPatch): string[] {
  return Object.keys(patch)
}
