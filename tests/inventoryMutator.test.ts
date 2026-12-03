import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { listInventory } from '@/api/generated/client/inventory'
import { preferResponses, respondWithAdapter } from './support/apiHarness'

describe('listInventory の API 境界', () => {
  it('Prism の正常応答を Zod で検証して返す', async () => {
    preferResponses('A001', 'example=normal')
    await expect(listInventory({ productCode: 'A001' })).resolves.toEqual({
      items: [
        { productCode: 'A001', productName: 'ボールペン 黒', quantity: 120 },
        { productCode: 'A001-R', productName: 'ボールペン 赤', quantity: 45 },
      ],
    })
  })

  it('仕様外のキーは除去する', async () => {
    respondWithAdapter({ items: [], extra: 'x' })
    await expect(listInventory({ productCode: 'A001' })).resolves.toEqual({ items: [] })
  })

  it('HTTP 500 は kind=http、契約違反は kind=contract の ApiError', async () => {
    preferResponses('A001', 'code=500')
    await expect(listInventory({ productCode: 'A001' })).rejects.toMatchObject({ kind: 'http', status: 500 })

    respondWithAdapter({ items: [{ productCode: 'A001', productName: 'x', quantity: 1.5 }] })
    const error = await listInventory({ productCode: 'A001' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).kind).toBe('contract')
  })
})
