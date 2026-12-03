import { isAxiosError, type AxiosRequestConfig } from 'axios'
import { ListInventoryResponse } from './generated/zod/inventory.zod'
import { ApiError } from './errors'
import { apiClient } from './http'

/**
 * listInventory 専用の Orval mutator。
 * HTTP の失敗を ApiError に変換し、成功本文を生成済み Zod スキーマで一度だけ検証する。
 */
export const listInventoryMutator = async <T>(config: AxiosRequestConfig): Promise<T> => {
  let data: unknown
  try {
    const response = await apiClient.request<unknown>(config)
    data = response.data
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.response) {
        throw new ApiError('http', error.message, error.response.status)
      }
      throw new ApiError('network', error.message)
    }
    throw error
  }

  const parsed = ListInventoryResponse.safeParse(data)
  if (!parsed.success) {
    throw new ApiError('contract', parsed.error.message)
  }
  return parsed.data as T
}
