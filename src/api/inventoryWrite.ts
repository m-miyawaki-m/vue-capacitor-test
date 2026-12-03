import type { AxiosResponse } from 'axios'
import type { z } from 'zod'
import { deleteInventory, patchInventory, replaceInventory } from './generated/client/inventory'
import type { InventoryItem, InventoryPatch, InventoryReplace } from './generated/client/models'
import { PatchInventoryResponse, ReplaceInventoryResponse } from './generated/zod/inventory.zod'
import { ApiError, toApiError } from './errors'

/**
 * 書き込み系の API 境界。生成 Axios 関数（または生成 mutation）の応答を受け、
 * HTTP の失敗を ApiError に変換し、成功本文を生成 Zod スキーマで検証する。
 */
export function validateItemResponse(
  schema: z.ZodType<InventoryItem>,
  response: AxiosResponse<unknown>,
): InventoryItem {
  const parsed = schema.safeParse(response.data)
  if (!parsed.success) throw new ApiError('contract', parsed.error.message)
  return parsed.data
}

export const validateReplaceResponse = (response: AxiosResponse<unknown>) =>
  validateItemResponse(ReplaceInventoryResponse, response)

export const validatePatchResponse = (response: AxiosResponse<unknown>) =>
  validateItemResponse(PatchInventoryResponse, response)

/** DELETE は 204（本文なし）だけを成功とする。 */
export function validateDeleteResponse(response: AxiosResponse<unknown>): void {
  if (response.status !== 204) {
    throw new ApiError('contract', `DELETE は 204 を期待したが ${response.status} を受け取った`)
  }
}

export async function replaceInventoryItem(productCode: string, body: InventoryReplace): Promise<InventoryItem> {
  try {
    return validateReplaceResponse(await replaceInventory(productCode, body))
  } catch (error) {
    throw toApiError(error)
  }
}

export async function patchInventoryItem(productCode: string, body: InventoryPatch): Promise<InventoryItem> {
  try {
    return validatePatchResponse(await patchInventory(productCode, body))
  } catch (error) {
    throw toApiError(error)
  }
}

export async function deleteInventoryItem(productCode: string): Promise<void> {
  try {
    validateDeleteResponse(await deleteInventory(productCode))
  } catch (error) {
    throw toApiError(error)
  }
}
