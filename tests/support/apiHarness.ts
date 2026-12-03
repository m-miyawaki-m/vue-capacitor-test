import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { apiClient } from '@/api/http'

export interface SentRequest {
  method: string
  url: string
  params: Record<string, unknown>
}

/** 送信された GET の記録（送信回数とクエリの検証に使う）。 */
export const sentRequests: SentRequest[] = []

/** 商品コードごとの Prefer 値の列。先頭から順に使い、最後の値は使い続ける。 */
const preferQueues = new Map<string, string[]>()

let installed = false

/**
 * Vitest から Prism に届くよう、共通 Axios インスタンスを Node の HTTP アダプターと絶対 baseURL に切り替える。
 */
export function installApiTestHarness(baseURL: string): void {
  apiClient.defaults.baseURL = baseURL
  apiClient.defaults.adapter = 'http'
  if (installed) return
  installed = true
  apiClient.interceptors.request.use((config) => {
    const params = (config.params ?? {}) as Record<string, unknown>
    sentRequests.push({ method: (config.method ?? 'get').toUpperCase(), url: config.url ?? '', params: { ...params } })
    const prefer = nextPrefer(String(params.productCode ?? ''))
    if (prefer) config.headers.set('Prefer', prefer)
    return config
  })
}

function nextPrefer(productCode: string): string | undefined {
  const queue = preferQueues.get(productCode)
  if (!queue || queue.length === 0) return undefined
  return queue.length > 1 ? queue.shift() : queue[0]
}

/**
 * 条件ごとに Prism の応答を選ぶ。例: preferResponses('A001', 'example=normal', 'example=changed')
 * 1回目は normal、2回目以降は changed を返す。
 */
export function preferResponses(productCode: string, ...values: string[]): void {
  preferQueues.set(productCode, [...values])
}

/** Prism を通さず、テスト用アダプターで任意の本文（契約違反など）を返す。 */
export function respondWithAdapter(body: unknown, options: { status?: number; gate?: Promise<void> } = {}): void {
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    await options.gate
    const response: AxiosResponse = {
      data: body,
      status: options.status ?? 200,
      statusText: 'OK',
      headers: {},
      config,
    }
    return response
  }
  apiClient.defaults.adapter = adapter
}

export function resetApiTestHarness(): void {
  sentRequests.length = 0
  preferQueues.clear()
  apiClient.defaults.adapter = 'http'
}

export function inventoryGets(): SentRequest[] {
  return sentRequests.filter((r) => r.method === 'GET' && r.url === '/api/inventory')
}
