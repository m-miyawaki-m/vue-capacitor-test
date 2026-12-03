import axios from 'axios'
import { searchLog } from '@/debug/searchLog'

/**
 * アプリ共通の Axios インスタンス。
 * ブラウザでは相対 URL のまま Vite の /api プロキシ経由で Prism に届く。
 * Vitest ではセットアップで絶対 baseURL と Node の HTTP アダプターを設定する。
 */
export const apiClient = axios.create({
  baseURL: '',
  timeout: 10_000,
})

if (import.meta.env.DEV) {
  // 開発時だけ、実際の通信境界で送信と応答の状態を記録する（本文は出さない）。
  apiClient.interceptors.request.use((config) => {
    searchLog('http', `${(config.method ?? 'get').toUpperCase()} ${config.url ?? ''}`, { ...(config.params ?? {}) })
    return config
  })
  apiClient.interceptors.response.use(
    (response) => {
      searchLog('http', `HTTP ${response.status}`, { url: response.config.url })
      return response
    },
    (error: unknown) => {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined
      searchLog('http', status === undefined ? '通信失敗（応答なし）' : `HTTP ${status}`, {
        url: axios.isAxiosError(error) ? error.config?.url : undefined,
      })
      return Promise.reject(error)
    },
  )
}
