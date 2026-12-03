import { describe, expect, it } from 'vitest'
import { getListInventoryQueryKey } from '@/api/generated/client/inventory'
import type { InventoryList } from '@/api/generated/client/models'
import { createAppQueryClient } from '@/api/queryClient'
import { useInventoryQueryCriteriaStore } from '@/stores/inventoryQueryCriteriaStore'
import { useInventoryStore } from '@/stores/inventoryStore'
import { inventoryGets, preferResponses } from './support/apiHarness'
import { mountApp } from './support/mountApp'

const keyOf = (productCode: string) => getListInventoryQueryKey({ productCode })
const quantitiesIn = (data: InventoryList | undefined) => data?.items.map((i) => i.quantity)

describe('Pinia + Vue Query 版（AC4）', () => {
  it('条件別にキャッシュし、保持中のページ往復で通信せず復元し、同条件の再検索は GET 1回で更新する', async () => {
    const app = await mountApp('/inventory-query')
    preferResponses('A001', 'example=normal', 'example=changed')
    preferResponses('B001', 'example=empty')
    await app.search('A001')
    await app.search('B001')

    expect(quantitiesIn(app.queryClient.getQueryData<InventoryList>(keyOf('A001')))).toEqual([120, 45])
    expect(app.queryClient.getQueryData<InventoryList>(keyOf('B001'))?.items).toEqual([])
    // 結果は Query キャッシュだけが持ち、Pinia には確定条件だけを置く。Pinia 単独版の Store には何も入らない。
    expect(useInventoryQueryCriteriaStore(app.pinia).confirmedProductCode).toBe('B001')
    expect(useInventoryStore(app.pinia).lastCriteria).toBeNull()

    await app.navigate('/inventory')
    await app.navigate('/inventory-query')
    expect((app.input().element as HTMLInputElement).value).toBe('B001')
    expect(app.wrapper.find('[data-testid="empty"]').exists()).toBe(true)
    expect(inventoryGets()).toHaveLength(2)

    // A001 に戻す（キャッシュはあるが staleTime: 0 のため条件切替で取得する）
    await app.search('A001')
    expect(inventoryGets()).toHaveLength(3)
    expect(app.quantities()).toEqual(['在庫 80', '在庫 0'])

    // 同条件の明示的な再検索は refetch で GET 1回
    preferResponses('A001', 'example=normal')
    await app.submit()
    await app.settle()
    expect(inventoryGets()).toHaveLength(4)
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])
    expect(quantitiesIn(app.queryClient.getQueryData<InventoryList>(keyOf('A001')))).toEqual([120, 45])
  })

  it('保持期限（gcTime）後にページへ戻ると確定条件で GET を1回行う', async () => {
    // 本番値は 5 分。テストでは gcTime だけ短くして失効後の挙動を確かめる。
    const app = await mountApp('/inventory-query', { queryClient: createAppQueryClient({ gcTime: 50 }) })
    preferResponses('A001', 'example=normal', 'example=changed')
    await app.search('A001')
    expect(inventoryGets()).toHaveLength(1)

    await app.navigate('/inventory')
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(app.queryClient.getQueryData(keyOf('A001'))).toBeUndefined()

    await app.navigate('/inventory-query')
    await app.settle()
    expect(inventoryGets()).toHaveLength(2)
    expect(inventoryGets()[1]?.params).toEqual({ productCode: 'A001' })
    expect(app.quantities()).toEqual(['在庫 80', '在庫 0'])
  })
})
