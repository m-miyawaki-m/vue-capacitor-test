import { describe, expect, it, vi } from 'vitest'
import { createAppQueryClient } from '@/api/queryClient'
import { preferResponses } from './support/apiHarness'
import { mountApp } from './support/mountApp'

const PINIA = '[検索PoC][Pinia 単独版]'
const QUERY = '[検索PoC][Pinia+Query 版]'
const HTTP = '[検索PoC][HTTP]'

/** console.info の呼び出しを [ラベル, メッセージ, 詳細] で取り出す。 */
function logs() {
  return vi.mocked(console.info).mock.calls.map(([label, message, detail]) => ({ label, message, detail }))
}
function clearLogs() {
  vi.mocked(console.info).mockClear()
}
/** ラベルとメッセージだけの列（順序の検証用）。 */
function trail() {
  return logs().map((l) => `${l.label} ${l.message}`)
}
function expectNoResponseBody() {
  // 応答本文（商品名など）はログに出さない。
  expect(JSON.stringify(logs())).not.toContain('ボールペン')
}

describe('開発時ログ：Pinia 単独版', () => {
  it('検索確定・実際の GET・成功件数、同条件の再検索と失敗、ページ復帰時の Store からの復元を出す', async () => {
    const app = await mountApp('/inventory')
    preferResponses('A001', 'example=normal', 'code=500')
    await app.search('A001')
    expect(logs()).toEqual([
      { label: PINIA, message: '検索確定', detail: { productCode: 'A001' } },
      { label: PINIA, message: 'Store action 取得開始', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'GET /api/inventory', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'HTTP 200', detail: { url: '/api/inventory' } },
      { label: PINIA, message: '取得成功 → Pinia Store に保存', detail: { productCode: 'A001', count: 2 } },
    ])

    clearLogs()
    await app.submit()
    await app.settle()
    expect(logs()).toEqual([
      { label: PINIA, message: '同条件の再検索', detail: { productCode: 'A001' } },
      { label: PINIA, message: 'Store action 取得開始', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'GET /api/inventory', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'HTTP 500', detail: { url: '/api/inventory' } },
      {
        label: PINIA,
        message: '取得失敗（前回の成功結果はStoreに保持）',
        detail: { productCode: 'A001', kind: 'http', status: 500 },
      },
    ])

    clearLogs()
    await app.navigate('/inventory-query')
    await app.navigate('/inventory')
    expect(logs()).toEqual([
      { label: PINIA, message: 'ページ復帰: Pinia Store から結果を復元', detail: { productCode: 'A001', count: 2 } },
    ])
    expectNoResponseBody()
  })

  it('初回の失敗は保持を明記せず、ページ復帰でも「復元」とは出さない', async () => {
    const app = await mountApp('/inventory')
    preferResponses('A001', 'code=500')
    await app.search('A001')
    expect(logs().at(-1)).toEqual({
      label: PINIA,
      message: '取得失敗',
      detail: { productCode: 'A001', kind: 'http', status: 500 },
    })

    clearLogs()
    await app.navigate('/inventory-query')
    await app.navigate('/inventory')
    expect(trail()).toEqual([`${PINIA} ページ復帰: Pinia Store に結果なし（復元なし）`])
  })
})

describe('開発時ログ：Pinia + Query 版', () => {
  it('検索確定・取得開始・実際の GET・成功件数、ページ復帰時のキャッシュからの復元、同条件の再検索を出す', async () => {
    const app = await mountApp('/inventory-query')
    preferResponses('A001', 'example=normal', 'example=empty')
    await app.search('A001')
    expect(logs()).toEqual([
      { label: QUERY, message: '検索確定（キー変更で取得）', detail: { productCode: 'A001' } },
      { label: QUERY, message: 'Query 取得開始', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'GET /api/inventory', detail: { productCode: 'A001' } },
      { label: HTTP, message: 'HTTP 200', detail: { url: '/api/inventory' } },
      { label: QUERY, message: '取得成功 → Query キャッシュに保存', detail: { productCode: 'A001', count: 2 } },
    ])

    clearLogs()
    await app.navigate('/inventory')
    await app.navigate('/inventory-query')
    // 復元の事実だけを出し、HTTP ログが続かないことで通信がなかったと判別できる。
    expect(logs()).toEqual([
      { label: QUERY, message: 'ページ復帰: Query キャッシュから結果を復元', detail: { productCode: 'A001', count: 2 } },
    ])

    clearLogs()
    await app.submit()
    await app.settle()
    expect(trail()).toEqual([
      `${QUERY} 同条件の再検索（refetch）`,
      `${QUERY} Query 取得開始`,
      `${HTTP} GET /api/inventory`,
      `${HTTP} HTTP 200`,
      `${QUERY} 取得成功 → Query キャッシュに保存`,
    ])
    expect(logs().at(-1)?.detail).toEqual({ productCode: 'A001', count: 0 })
    expectNoResponseBody()
  })

  it('失敗は種類と状態コードだけを出し、前回の成功結果があるときだけ保持を明記する', async () => {
    const app = await mountApp('/inventory-query')
    preferResponses('A001', 'code=500', 'example=normal', 'code=500')
    await app.search('A001')
    expect(logs().at(-1)).toEqual({
      label: QUERY,
      message: '取得失敗',
      detail: { productCode: 'A001', kind: 'http', status: 500 },
    })

    await app.submit()
    await app.settle()
    clearLogs()
    await app.submit()
    await app.settle()
    expect(logs().at(-1)).toEqual({
      label: QUERY,
      message: '取得失敗（前回の成功結果はキャッシュに保持）',
      detail: { productCode: 'A001', kind: 'http', status: 500 },
    })
  })

  it('保持期限後に戻ったときは「復元」と出さず、キャッシュに結果なしと実際の GET を出す', async () => {
    const app = await mountApp('/inventory-query', { queryClient: createAppQueryClient({ gcTime: 50 }) })
    preferResponses('A001', 'example=normal')
    await app.search('A001')
    await app.navigate('/inventory')
    await new Promise((resolve) => setTimeout(resolve, 200))

    clearLogs()
    await app.navigate('/inventory-query')
    await app.settle()
    expect(trail()).toEqual([
      `${QUERY} ページ復帰: Query キャッシュに結果なし（復元なし）`,
      `${QUERY} Query 取得開始`,
      `${HTTP} GET /api/inventory`,
      `${HTTP} HTTP 200`,
      `${QUERY} 取得成功 → Query キャッシュに保存`,
    ])
  })
})
