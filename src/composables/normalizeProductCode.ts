/** 入力された商品コードの前後の空白を除く。空なら null（検索しない）。 */
export function normalizeProductCode(input: string): string | null {
  const trimmed = input.trim()
  return trimmed.length > 0 ? trimmed : null
}
