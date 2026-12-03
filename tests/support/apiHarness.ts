import axios, { type AxiosAdapter, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { apiClient } from '@/api/http'

export interface SentRequest {
  method: string
  url: string
  params: Record<string, unknown>
  /** 送信した JSON 本文（なければ undefined）。 */
  body?: unknown
}

/** 送信された要求の記録（送信回数・クエリ・本文の検証に使う）。 */
export const sentRequests: SentRequest[] = []

/** 検索：商品コードごとの Prefer 値の列。書き込み：メソッドごとの列。先頭から使い、最後の値は使い続ける。 */
const preferQueues = new Map<string, string[]>()

let installed = false

/**
 * Vitest から Prism に届くよう、検索用の apiClient と、書き込み系の生成関数が使う既定の axios の両方を
 * Node の HTTP アダプターと絶対 baseURL に切り替え、送信を記録する。
 */
export function installApiTestHarness(baseURL: string): void {
  for (const instance of [apiClient, axios]) {
    instance.defaults.baseURL = baseURL
    instance.defaults.adapter = 'http'
  }
  if (installed) return
  installed = true
  for (const instance of [apiClient, axios] as AxiosInstance[]) {
    instance.interceptors.request.use((config) => {
      const method = (config.method ?? 'get').toUpperCase()
      const params = (config.params ?? {}) as Record<string, unknown>
      const body = typeof config.data === 'string' ? safeJson(config.data) : config.data
      sentRequests.push({ method, url: config.url ?? '', params: { ...params }, ...(body === undefined ? {} : { body }) })
      const key = method === 'GET' ? String(params.productCode ?? '') : method
      const prefer = nextPrefer(key)
      if (prefer) config.headers.set('Prefer', prefer)
      return config
    })
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function nextPrefer(key: string): string | undefined {
  const queue = preferQueues.get(key)
  if (!queue || queue.length === 0) return undefined
  return queue.length > 1 ? queue.shift() : queue[0]
}

/**
 * 検索の条件ごとに Prism の応答を選ぶ。例: preferResponses('A001', 'example=normal', 'example=changed')
 * 1回目は normal、2回目以降は changed を返す。
 */
export function preferResponses(productCode: string, ...values: string[]): void {
  preferQueues.set(productCode, [...values])
}

/** 書き込みのメソッドごとに Prism の応答を選ぶ。例: preferWrite('PATCH', 'code=500') */
export function preferWrite(method: 'PUT' | 'PATCH' | 'DELETE' | 'POST', ...values: string[]): void {
  preferQueues.set(method, [...values])
}

/**
 * Prism を通さず、テスト用アダプターで任意の応答を返す。gate を渡すと解放するまで応答を止める。
 * client: 'search' は検索の apiClient、'write' は書き込み系が使う既定の axios に差し込む。
 */
export function respondWithAdapter(
  body: unknown,
  options: { status?: number; gate?: Promise<void>; client?: 'search' | 'write' } = {},
): void {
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
  const target = options.client === 'write' ? axios : apiClient
  target.defaults.adapter = adapter
}

export function resetApiTestHarness(): void {
  sentRequests.length = 0
  preferQueues.clear()
  apiClient.defaults.adapter = 'http'
  axios.defaults.adapter = 'http'
}

export function inventoryGets(): SentRequest[] {
  return sentRequests.filter((r) => r.method === 'GET' && r.url === '/api/inventory')
}

export function writeRequests(): SentRequest[] {
  return sentRequests.filter((r) => r.method !== 'GET')
}
