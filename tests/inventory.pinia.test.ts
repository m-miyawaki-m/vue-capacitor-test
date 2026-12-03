import { describe, expect, it } from 'vitest'
import { useInventoryStore } from '@/stores/inventoryStore'
import { inventoryGets, preferResponses } from './support/apiHarness'
import { mountApp } from './support/mountApp'

describe('Pinia 単独版（AC3）', () => {
  it('結果を Store から読め、ページ往復で条件と結果を復元し、同条件の再検索は GET 1回で結果を更新する', async () => {
    const app = await mountApp('/inventory')
    preferResponses('A001', 'example=normal', 'example=changed')
    await app.search('A001')

    const store = useInventoryStore(app.pinia)
    expect(store.lastCriteria).toBe('A001')
    expect(store.entries.get('A001')?.data?.items.map((i) => i.quantity)).toEqual([120, 45])

    await app.navigate('/inventory-query')
    expect(app.wrapper.find('[data-testid="quantity"]').exists()).toBe(false)
    await app.navigate('/inventory')
    expect((app.input().element as HTMLInputElement).value).toBe('A001')
    expect(app.wrapper.get('[data-testid="criteria"]').text()).toContain('A001')
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])
    expect(inventoryGets()).toHaveLength(1)

    await app.submit()
    await app.settle()
    expect(inventoryGets()).toHaveLength(2)
    expect(app.quantities()).toEqual(['在庫 80', '在庫 0'])
    expect(store.entries.get('A001')?.data?.items.map((i) => i.quantity)).toEqual([80, 0])
  })

  it('条件ごとに結果・エラーを分けて保持する', async () => {
    const app = await mountApp('/inventory')
    preferResponses('A001', 'example=normal')
    preferResponses('B001', 'code=500')
    await app.search('A001')
    await app.search('B001')

    const store = useInventoryStore(app.pinia)
    expect(store.entries.get('A001')?.error).toBeNull()
    expect(store.entries.get('A001')?.data?.items).toHaveLength(2)
    expect(store.entries.get('B001')?.data).toBeNull()
    expect(store.entries.get('B001')?.error).toBeTruthy()
  })

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    '予約名と同じ商品コード %s も通常の条件として検索・保持する',
    async (code) => {
      const app = await mountApp('/inventory')
      preferResponses(code, 'example=normal')
      await app.search(code)

      const store = useInventoryStore(app.pinia)
      expect(inventoryGets()).toEqual([{ method: 'GET', url: '/api/inventory', params: { productCode: code } }])
      expect(store.entries.get(code)?.data?.items.map((i) => i.quantity)).toEqual([120, 45])
      expect(store.entries.get(code)?.loading).toBe(false)
      expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])
      expect(app.button().attributes('disabled')).toBeUndefined()
    },
  )
})
