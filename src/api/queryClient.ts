import { QueryClient, type DefaultOptions } from '@tanstack/vue-query'

export const INVENTORY_QUERY_GC_TIME = 5 * 60 * 1000

/**
 * PoC の Query 既定値。明示的な検索だけで通信し、自動再取得とリトライを止める。
 * テストでは gcTime だけ短くして保持期限後の挙動を確かめる。
 */
export function createAppQueryClient(overrides: { gcTime?: number } = {}): QueryClient {
  const queries: DefaultOptions['queries'] = {
    staleTime: 0,
    gcTime: overrides.gcTime ?? INVENTORY_QUERY_GC_TIME,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }
  return new QueryClient({ defaultOptions: { queries } })
}
