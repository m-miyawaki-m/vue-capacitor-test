import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { InventoryList } from '@/api/generated/client/models'
import { getListInventoryQueryKey } from '@/api/generated/client/inventory'
import { useInventoryStore } from '@/stores/inventoryStore'
import { inventoryGets, preferResponses, preferWrite, respondWithAdapter, writeRequests } from './support/apiHarness'
import { mountApp } from './support/mountApp'

const NORMAL_ROWS = [
  { name: 'ボールペン 黒', quantity: '在庫 120' },
  { name: 'ボールペン 赤', quantity: '在庫 45' },
]

async function openWithResults(path: string) {
  const app = await mountApp(path)
  preferResponses('A001', 'example=normal')
  await app.search('A001')
  expect(app.rows()).toEqual(NORMAL_ROWS)
  return app
}

function deferred() {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  return { gate, release }
}

/** 両版で同じ操作を確かめる。Pinia 版は Store action、併用版は生成 mutation と Query キャッシュで処理する。 */
describe.each([
  { name: 'Pinia 単独版', path: '/inventory', other: '/inventory-query' },
  { name: 'Pinia + Vue Query 版', path: '/inventory-query', other: '/inventory' },
])('$name の編集', ({ path, other }) => {
  it('行を選ぶと現在の値で編集欄が開き、Prism 固定応答の注意を表示する', async () => {
    const app = await openWithResults(path)
    expect(app.text('prism-note')).toContain('再検索すると固定データに戻ります')
    await app.selectRow('A001')
    expect(app.editInput('name')).toBe('ボールペン 黒')
    expect(app.editInput('quantity')).toBe('120')
  })

  it('全更新は PUT で両項目を送り、成功後に送信した値を表示する（Prism の固定応答ではなく）', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    await app.editField('name', 'ボールペン 青')
    await app.editField('quantity', '7')
    await app.click('edit-replace')
    await app.settleEdit()

    expect(writeRequests()).toEqual([
      { method: 'PUT', url: '/api/inventory/A001', params: {}, body: { productName: 'ボールペン 青', quantity: 7 } },
    ])
    expect(app.rows()[0]).toEqual({ name: 'ボールペン 青', quantity: '在庫 7' })
    expect(app.text('edit-success')).toContain('全更新しました')
    expect(app.wrapper.find('[data-testid="editor"]').exists()).toBe(false)
  })

  it('一部更新は変更した項目だけを PATCH し、その項目だけ反映する', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001-R')
    await app.editField('quantity', '0')
    await app.click('edit-patch')
    await app.settleEdit()

    expect(writeRequests()).toEqual([{ method: 'PATCH', url: '/api/inventory/A001-R', params: {}, body: { quantity: 0 } }])
    expect(app.rows()).toEqual([NORMAL_ROWS[0], { name: 'ボールペン 赤', quantity: '在庫 0' }])
    expect(app.text('edit-success')).toContain('一部更新しました')
  })

  it('差分がない一部更新は通信せず、その旨を表示する', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    await app.editField('quantity', '999')
    await app.editField('quantity', '120')
    await app.click('edit-patch')
    expect(writeRequests()).toHaveLength(0)
    expect(app.text('edit-notice')).toBe('変更がないため送信しません')
  })

  it('不正な数量・空の商品名では送信ボタンが無効で通信しない', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    for (const bad of ['-1', '1.5', '']) {
      await app.editField('quantity', bad)
      expect(app.wrapper.get('[data-testid="edit-patch"]').attributes('disabled')).toBeDefined()
      expect(app.wrapper.get('[data-testid="edit-replace"]').attributes('disabled')).toBeDefined()
    }
    await app.editField('quantity', '1')
    await app.editField('name', '')
    expect(app.wrapper.get('[data-testid="edit-patch"]').attributes('disabled')).toBeDefined()
    await app.click('edit-patch')
    expect(writeRequests()).toHaveLength(0)
  })

  it('削除は確認後に1回だけ DELETE し、行を除く。キャンセルでは通信しない', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    await app.click('edit-delete')
    await app.clickInDocument('delete-cancel')
    expect(writeRequests()).toHaveLength(0)

    await app.click('edit-delete')
    const ok = await (async () => {
      await app.clickInDocument('delete-ok')
      return document.querySelector<HTMLElement>('[data-testid="delete-ok"]')
    })()
    // 確認を閉じた後の連打は無視される
    ok?.click()
    ok?.click()
    await app.settleEdit()

    expect(writeRequests()).toEqual([{ method: 'DELETE', url: '/api/inventory/A001', params: {} }])
    expect(app.rows()).toEqual([NORMAL_ROWS[1]])
    expect(app.text('edit-success')).toContain('削除しました')
  })

  it.each([
    { method: 'PATCH' as const, button: 'edit-patch' },
    { method: 'PUT' as const, button: 'edit-replace' },
  ])('$method が失敗したら元の結果と編集中の値を保持し、エラーを表示する', async ({ method, button }) => {
    const app = await openWithResults(path)
    preferWrite(method, 'code=500')
    await app.selectRow('A001')
    await app.editField('quantity', '3')
    await app.click(button)
    await app.settleEdit()

    expect(writeRequests().map((r) => r.method)).toEqual([method])
    expect(app.text('edit-error')).toContain('HTTP 500')
    expect(app.rows()).toEqual(NORMAL_ROWS)
    expect(app.editInput('quantity')).toBe('3')
  })

  it('削除の失敗（404）では行を残す', async () => {
    const app = await openWithResults(path)
    preferWrite('DELETE', 'code=404')
    await app.selectRow('A001')
    await app.click('edit-delete')
    await app.clickInDocument('delete-ok')
    await app.settleEdit()
    expect(app.text('edit-error')).toContain('HTTP 404')
    expect(app.rows()).toEqual(NORMAL_ROWS)
  })

  it('応答が契約に合わなければ（生成 Zod で検証）反映しない', async () => {
    const app = await openWithResults(path)
    respondWithAdapter({ productCode: 'A001', quantity: -5 }, { client: 'write' })
    await app.selectRow('A001')
    await app.editField('quantity', '3')
    await app.click('edit-patch')
    await app.settleEdit()
    expect(app.text('edit-error')).toContain('契約と一致しません')
    expect(app.rows()).toEqual(NORMAL_ROWS)
  })

  it('更新後に再検索すると Prism の固定データに戻る', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    await app.editField('quantity', '7')
    await app.click('edit-patch')
    await app.settleEdit()
    expect(app.rows()[0]?.quantity).toBe('在庫 7')

    await app.submit()
    await app.settle()
    expect(app.rows()).toEqual(NORMAL_ROWS)
  })

  it('書き込み中は他行の選択・検索・再送信を受け付けず、送信は1回だけ', async () => {
    const app = await openWithResults(path)
    const { gate, release } = deferred()
    respondWithAdapter({ productCode: 'A001', productName: 'x', quantity: 1 }, { client: 'write', gate })
    await app.selectRow('A001')
    await app.editField('quantity', '1')
    await app.click('edit-patch')

    expect(app.wrapper.get('[data-testid="select-A001-R"]').attributes('disabled')).toBeDefined()
    expect(app.button().attributes('disabled')).toBeDefined()
    expect(app.wrapper.get('[data-testid="edit-patch"]').attributes('disabled')).toBeDefined()
    // 無効なボタンでもイベントを直接送って、コントローラー側のガードを確かめる
    await app.wrapper.get('[data-testid="select-A001-R"]').trigger('click')
    await app.submit()
    await app.click('edit-replace')
    await app.click('edit-close')
    expect(writeRequests()).toHaveLength(1)
    expect(inventoryGets()).toHaveLength(1)
    expect(app.wrapper.get('[data-testid="editor"]').text()).toContain('A001')
    expect(app.wrapper.get('[data-testid="editor"]').text()).not.toContain('A001-R')

    release()
    await app.settleEdit()
    expect(app.rows()[0]?.quantity).toBe('在庫 1')
    expect(app.wrapper.find('[data-testid="editor"]').exists()).toBe(false)
    expect(app.text('edit-success')).toContain('一部更新しました')
  })

  it('検索の取得中は行の選択と送信を受け付けない（古い GET による上書きを防ぐ）', async () => {
    const app = await openWithResults(path)
    await app.selectRow('A001')
    await app.editField('quantity', '9')
    const { gate, release } = deferred()
    respondWithAdapter({ items: [{ productCode: 'A001', productName: 'ボールペン 黒', quantity: 120 }] }, { gate })
    await app.typeCode('A001')
    await app.submit()

    expect(app.wrapper.get('[data-testid="edit-patch"]').attributes('disabled')).toBeDefined()
    await app.click('edit-patch')
    expect(writeRequests()).toHaveLength(0)

    release()
    await app.settle()
    expect(app.wrapper.get('[data-testid="edit-patch"]').attributes('disabled')).toBeUndefined()
  })

  it('書き込み中に別ページへ移って戻っても処理中の扱いを保つ', async () => {
    const app = await openWithResults(path)
    const { gate, release } = deferred()
    respondWithAdapter({ productCode: 'A001', productName: 'x', quantity: 1 }, { client: 'write', gate })
    await app.selectRow('A001')
    await app.editField('quantity', '1')
    await app.click('edit-patch')

    await app.navigate(other)
    await app.navigate(path)
    expect(app.button().attributes('disabled')).toBeDefined()
    expect(app.wrapper.get('[data-testid="select-A001"]').attributes('disabled')).toBeDefined()
    if (path === '/inventory') expect(useInventoryStore(app.pinia).edit.pending).toBe(true)

    release()
    await vi_waitUntil(() => app.wrapper.get('[data-testid="select-A001"]').attributes('disabled') === undefined)
    if (path === '/inventory') expect(useInventoryStore(app.pinia).edit.pending).toBe(false)
    expect(app.rows()[0]?.quantity).toBe('在庫 1')
    expect(writeRequests()).toHaveLength(1)
  })
})

describe('反映範囲', () => {
  it('Pinia 版は Store のすべての条件の結果に反映する', async () => {
    const app = await openWithResults('/inventory')
    preferResponses('B001', 'example=normal')
    await app.search('B001')
    await app.selectRow('A001')
    await app.editField('quantity', '5')
    await app.click('edit-patch')
    await app.settleEdit()

    const store = useInventoryStore(app.pinia)
    for (const code of ['A001', 'B001']) {
      expect(store.entries.get(code)?.data?.items[0]?.quantity).toBe(5)
    }
  })

  it('併用版は一覧のすべての Query キャッシュに反映する', async () => {
    const app = await openWithResults('/inventory-query')
    preferResponses('B001', 'example=normal')
    await app.search('B001')
    await app.selectRow('A001')
    await app.editField('quantity', '5')
    await app.click('edit-patch')
    await app.settleEdit()

    for (const code of ['A001', 'B001']) {
      const cached = app.queryClient.getQueryData<InventoryList>(getListInventoryQueryKey({ productCode: code }))
      expect(cached?.items[0]?.quantity).toBe(5)
    }
  })
})

async function vi_waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 10_000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('condition not met')
    await new Promise((resolve) => setTimeout(resolve, 20))
    await flushPromises()
  }
}
