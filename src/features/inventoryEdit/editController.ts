import type { ComputedRef, Ref } from 'vue'
import type { InventoryItem, InventoryPatch, InventoryReplace } from '@/api/generated/client/models'

/**
 * 両版のページが編集コンポーネントへ配線する共通の口。
 * 選択・状態・操作をまとめ、ページの .vue は配線だけにする。
 */
export interface InventoryEditController {
  selected: ComputedRef<InventoryItem | null>
  /** 書き込み（PUT・PATCH・DELETE）の処理中。検索も止める。 */
  busy: ComputedRef<boolean>
  /**
   * 書き込み中、または一覧の検索取得中。行の選択と送信を止める。
   * 取得中の GET が後から届くと、成功後に反映した値を古い一覧で上書きするため。
   */
  locked: ComputedRef<boolean>
  errorMessage: ComputedRef<string | null>
  notice: Ref<string | null>
  select(item: InventoryItem): void
  close(): void
  replace(body: InventoryReplace): Promise<void>
  patch(body: InventoryPatch): Promise<void>
  remove(): Promise<void>
  noChange(): void
}

export const SUCCESS_NOTICE = {
  replace: '全更新しました（送信した値を画面に反映）',
  patch: '一部更新しました（送信した値を画面に反映）',
  remove: '削除しました（画面から除去）',
} as const

export const NO_CHANGE_NOTICE = '変更がないため送信しません'
