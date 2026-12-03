import { ApiError } from '@/api/errors'
import type { InventoryList } from '@/api/generated/client/models'

export type SearchVariant = 'pinia' | 'query' | 'http'

const LABELS: Record<SearchVariant, string> = {
  pinia: '[検索PoC][Pinia 単独版]',
  query: '[検索PoC][Pinia+Query 版]',
  // 共通 Axios インスタンスで実際に送受信した HTTP。どちらの版の通信かは直前のログで判別する。
  http: '[検索PoC][HTTP]',
}

/**
 * 比較用の開発時ログ。Vite の開発サーバーと Vitest（import.meta.env.DEV が真）でだけ出力し、
 * 本番ビルドでは呼び出しごと除去される。応答本文は出さず、件数・失敗の種類だけを出す。
 */
export function searchLog(variant: SearchVariant, message: string, detail?: Record<string, unknown>): void {
  if (!import.meta.env.DEV) return
  if (detail) console.info(LABELS[variant], message, detail)
  else console.info(LABELS[variant], message)
}

export function summarizeResult(data: InventoryList | null | undefined): { count: number } {
  return { count: data?.items.length ?? 0 }
}

/** 失敗時のメッセージ。前回の成功結果が実際に残っているときだけ保持を明記する。 */
export function failureMessage(storage: 'Store' | 'キャッシュ', hasPreviousData: boolean): string {
  return hasPreviousData ? `取得失敗（前回の成功結果は${storage}に保持）` : '取得失敗'
}

export function summarizeError(error: unknown): { kind: string; status?: number } {
  if (error instanceof ApiError) {
    return error.status === undefined ? { kind: error.kind } : { kind: error.kind, status: error.status }
  }
  return { kind: 'unknown' }
}
