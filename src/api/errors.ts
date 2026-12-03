export type ApiErrorKind = 'http' | 'contract' | 'network'

/** API 境界で正規化した失敗。画面は kind で表示を分ける。 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'http':
        return `取得エラー（HTTP ${error.status ?? '不明'}）`
      case 'contract':
        return '取得エラー（応答が契約と一致しません）'
      case 'network':
        return '取得エラー（通信に失敗しました）'
    }
  }
  return '取得エラー（不明なエラー）'
}
