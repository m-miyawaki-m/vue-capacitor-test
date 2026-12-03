import axios from 'axios'

/**
 * アプリ共通の Axios インスタンス。
 * ブラウザでは相対 URL のまま Vite の /api プロキシ経由で Prism に届く。
 * Vitest ではセットアップで絶対 baseURL と Node の HTTP アダプターを設定する。
 */
export const apiClient = axios.create({
  baseURL: '',
  timeout: 10_000,
})
