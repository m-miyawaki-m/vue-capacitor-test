import { z } from 'zod'
import type { InventoryPatch } from '@/api/generated/client/models'
import { PatchInventoryBody, PatchInventoryParams } from '@/api/generated/zod/inventory.zod'

/**
 * PATCH の送信前検証。契約（open.yaml）から生成した Zod スキーマを再利用する。
 * TanStack Query も Pinia も差分を自動では検知しないため、差分本文はフォーム側で作り、ここで契約に照らして確かめる。
 */

/** 検証エラー1件。配列の検証では index と productCode で行を特定できる。 */
export interface PatchIssue {
  /** Zod の失敗パス。配列では先頭が行番号（例: [1, 'changes', 'quantity']）。 */
  path: PropertyKey[]
  message: string
  /** 配列の検証でだけ入る、失敗した行の位置。 */
  index?: number
  /** 失敗した行の商品コード（文字列として読めた場合）。 */
  productCode?: string
}

export type PatchValidationResult<T> = { ok: true; value: T } | { ok: false; issues: PatchIssue[] }

/** 1件分の PATCH 本文を検証する（空オブジェクト・null・未知キー・不正値は不可）。 */
export function validatePatchBody(body: unknown): PatchValidationResult<InventoryPatch> {
  const parsed = PatchInventoryBody.safeParse(body)
  if (parsed.success) return { ok: true, value: parsed.data as InventoryPatch }
  return { ok: false, issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })) }
}

/** 未送信差分の1行。商品コードは URL のパス値と同じ制約、changes は PATCH 本文と同じ制約。 */
export const PendingPatchEntry = z.strictObject({
  productCode: PatchInventoryParams.shape.productCode,
  changes: PatchInventoryBody,
})

/** 未送信差分の配列。最小1件、商品コードの重複は不可。 */
export const PendingPatchList = z
  .array(PendingPatchEntry)
  .min(1, '未送信の差分が1件もありません')
  .superRefine((entries, ctx) => {
    const firstIndex = new Map<string, number>()
    entries.forEach((entry, index) => {
      const seen = firstIndex.get(entry.productCode)
      if (seen === undefined) {
        firstIndex.set(entry.productCode, index)
        return
      }
      ctx.addIssue({
        code: 'custom',
        path: [index, 'productCode'],
        message: `商品コード ${entry.productCode} が重複しています（${seen} 行目と同じ）`,
      })
    })
  })

export type PendingPatch = { productCode: string; changes: InventoryPatch }

/** 未送信差分の配列を検証する。失敗時は行番号と商品コードで行を特定できる。 */
export function validatePendingPatches(input: unknown): PatchValidationResult<PendingPatch[]> {
  const parsed = PendingPatchList.safeParse(input)
  if (parsed.success) return { ok: true, value: parsed.data as PendingPatch[] }
  const rows = Array.isArray(input) ? input : []
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => {
      const index = typeof issue.path[0] === 'number' ? issue.path[0] : undefined
      const row: unknown = index === undefined ? undefined : rows[index]
      const code =
        row !== null && typeof row === 'object' && typeof (row as { productCode?: unknown }).productCode === 'string'
          ? (row as { productCode: string }).productCode
          : undefined
      return {
        path: issue.path,
        message: issue.message,
        ...(index === undefined ? {} : { index }),
        ...(code === undefined ? {} : { productCode: code }),
      }
    }),
  }
}
