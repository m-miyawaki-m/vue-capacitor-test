import { flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { inventoryGets, preferResponses, respondWithAdapter } from './support/apiHarness'
import { mountApp } from './support/mountApp'

/** 両ページに共通の受入基準（AC1・AC2・AC5）。同じ検索を Pinia 単独版と Query 併用版で確かめる。 */
describe.each([
  { name: 'Pinia 単独版', path: '/inventory' },
  { name: 'Pinia + Vue Query 版', path: '/inventory-query' },
])('$name 共通', ({ path }) => {
  it('AC1: 初回表示・入力中・空白入力では通信せず、確定でトリム済み条件を1回送る', async () => {
    const app = await mountApp(path)
    expect(inventoryGets()).toHaveLength(0)

    await app.typeCode('A0')
    await app.typeCode('A001')
    expect(inventoryGets()).toHaveLength(0)

    await app.typeCode('   ')
    // 入力反映と再描画の完了を明示的に待ってから、無効化と通信なしを確かめる。
    await vi.waitFor(() => expect(app.button().attributes('disabled')).toBeDefined())
    await app.submit()
    await app.button().trigger('click')
    await flushPromises()
    expect(inventoryGets()).toHaveLength(0)

    preferResponses('A001', 'example=normal')
    await app.search('  A001  ')
    expect(inventoryGets()).toEqual([{ method: 'GET', url: '/api/inventory', params: { productCode: 'A001' } }])
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])
  })

  it('AC2: 空配列は0件と表示する', async () => {
    const app = await mountApp(path)
    preferResponses('Z999', 'example=empty')
    await app.search('Z999')
    expect(app.wrapper.find('[data-testid="empty"]').text()).toBe('0件')
    expect(app.errorText()).toBeNull()
  })

  it('AC2: HTTP 500 はエラーと表示する', async () => {
    const app = await mountApp(path)
    preferResponses('A001', 'code=500')
    await app.search('A001')
    expect(app.errorText()).toContain('HTTP 500')
    expect(app.quantities()).toEqual([])
  })

  it('AC2: 契約不一致（在庫数が負・必須項目欠落）はエラーと表示する', async () => {
    const app = await mountApp(path)
    respondWithAdapter({ items: [{ productCode: 'A001', quantity: -1 }] })
    await app.search('A001')
    expect(inventoryGets()).toHaveLength(1)
    expect(app.errorText()).toContain('契約と一致しません')
    expect(app.quantities()).toEqual([])
  })

  it('AC2: 取得中は処理中表示と検索ボタンの無効化で分かる', async () => {
    const app = await mountApp(path)
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    respondWithAdapter({ items: [{ productCode: 'A001', productName: 'ボールペン 黒', quantity: 1 }] }, { gate })

    await app.typeCode('A001')
    await app.submit()
    expect(app.wrapper.find('[data-testid="loading"]').exists()).toBe(true)
    expect(app.button().attributes('disabled')).toBeDefined()

    release()
    await app.settle()
    expect(app.wrapper.find('[data-testid="loading"]').exists()).toBe(false)
    expect(app.quantities()).toEqual(['在庫 1'])
  })

  it('AC5: 同条件の再検索失敗時は前回の成功結果とエラーを表示する', async () => {
    const app = await mountApp(path)
    preferResponses('A001', 'example=normal', 'code=500')
    await app.search('A001')
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])

    await app.submit()
    await app.settle()
    expect(inventoryGets()).toHaveLength(2)
    expect(app.errorText()).toContain('HTTP 500')
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])
  })

  it('AC5: 別条件に切り替えるとその条件の結果だけを表示する', async () => {
    const app = await mountApp(path)
    preferResponses('A001', 'example=normal')
    preferResponses('B001', 'example=changed')
    await app.search('A001')
    expect(app.quantities()).toEqual(['在庫 120', '在庫 45'])

    await app.search('B001')
    expect(inventoryGets().map((r) => r.params.productCode)).toEqual(['A001', 'B001'])
    expect(app.wrapper.get('[data-testid="criteria"]').text()).toContain('B001')
    expect(app.quantities()).toEqual(['在庫 80', '在庫 0'])
  })
})
