import { describe, expect, inject, it } from 'vitest'
import { createApp, defineComponent } from 'vue'
import { VueQueryPlugin } from '@tanstack/vue-query'
import type { AxiosError, AxiosRequestConfig } from 'axios'
import {
  createInventory,
  deleteInventory,
  getCreateInventoryMutationOptions,
  getPatchInventoryMutationOptions,
  getReplaceInventoryMutationOptions,
  listInventory,
  patchInventory,
  replaceInventory,
  usePatchInventory,
  type CreateInventoryMutationVariables,
  type PatchInventoryMutationVariables,
  type ReplaceInventoryMutationVariables,
} from '@/api/generated/client/inventory'
import {
  CreateInventoryBody,
  CreateInventoryResponse,
  DeleteInventoryParams,
  ListInventoryQueryParams,
  PatchInventoryParams,
  ReplaceInventoryParams,
  PatchInventoryBody,
  PatchInventoryResponse,
  ReplaceInventoryBody,
  ReplaceInventoryResponse,
} from '@/api/generated/zod/inventory.zod'
import { createAppQueryClient } from '@/api/queryClient'
import { preferResponses } from './support/apiHarness'

/**
 * 書き込み系 API の契約確認。生成された Axios 関数・mutation を Prism に接続する。
 * 生成関数は既定の axios を使うため、テストでは baseURL と Node HTTP アダプターを引数で渡す。
 */
const axiosOptions = (extra: AxiosRequestConfig = {}): AxiosRequestConfig => ({
  baseURL: inject('prismBaseUrl'),
  adapter: 'http',
  ...extra,
})
const prefer = (value: string) => axiosOptions({ headers: { Prefer: value } })

/**
 * 生成 mutation オプションの mutationFn を取り出す。vue-query の UseMutationOptions は ref も許す型のため、
 * プレーンなオブジェクトとして扱うときだけ型を絞る。
 */
function mutationFnOf<TVariables, TResult>(options: unknown): (variables: TVariables) => Promise<TResult> {
  return (options as { mutationFn: (variables: TVariables) => Promise<TResult> }).mutationFn
}

async function statusOf(promise: Promise<unknown>): Promise<number | undefined> {
  try {
    await promise
    return undefined
  } catch (error) {
    return (error as AxiosError).response?.status
  }
}

describe('POST /api/inventory', () => {
  it('生成 mutation から登録し 201 と在庫1件を受け取る', async () => {
    const mutationFn = mutationFnOf<CreateInventoryMutationVariables, Awaited<ReturnType<typeof createInventory>>>(
      getCreateInventoryMutationOptions({ axios: axiosOptions() }),
    )
    const response = await mutationFn({ data: { productCode: 'B001', productName: 'ノート A5', quantity: 30 } })
    expect(response.status).toBe(201)
    expect(CreateInventoryResponse.parse(response.data)).toEqual({ productCode: 'B001', productName: 'ノート A5', quantity: 30 })
  })

  it('必須項目の欠落は 422、登録済みは 409（Prefer で選択）', async () => {
    const missing = { productCode: 'B001', productName: 'x' } as unknown as Parameters<typeof createInventory>[0]
    expect(await statusOf(createInventory(missing, axiosOptions()))).toBe(422)
    expect(await statusOf(createInventory({ productCode: 'A001', productName: 'x', quantity: 1 }, prefer('code=409')))).toBe(409)
  })
})

describe('PUT /api/inventory/{productCode}', () => {
  it('商品名・数量の全置換で 200', async () => {
    const mutationFn = mutationFnOf<ReplaceInventoryMutationVariables, Awaited<ReturnType<typeof replaceInventory>>>(
      getReplaceInventoryMutationOptions({ axios: axiosOptions() }),
    )
    const response = await mutationFn({ productCode: 'A001', data: { productName: 'ボールペン 黒（替芯付）', quantity: 100 } })
    expect(response.status).toBe(200)
    expect(response.config.url).toBe('/api/inventory/A001')
    expect(ReplaceInventoryResponse.parse(response.data).quantity).toBe(100)
  })

  it('片方だけ・本文での商品コード指定は 422。生成 Zod も同じ本文を拒否する', async () => {
    const partial = { productName: 'x' } as unknown as Parameters<typeof replaceInventory>[1]
    const withCode = { productCode: 'Z', productName: 'x', quantity: 1 } as unknown as Parameters<typeof replaceInventory>[1]
    expect(await statusOf(replaceInventory('A001', partial, axiosOptions()))).toBe(422)
    expect(await statusOf(replaceInventory('A001', withCode, axiosOptions()))).toBe(422)
    expect(ReplaceInventoryBody.safeParse(partial).success).toBe(false)
    expect(ReplaceInventoryBody.safeParse(withCode).success).toBe(false)
  })
})

describe('PATCH /api/inventory/{productCode}', () => {
  it.each([
    { name: '数量だけ', data: { quantity: 75 } },
    { name: '商品名だけ', data: { productName: 'ボールペン 黒 0.5mm' } },
  ])('$name を送ると、その項目だけが本文に入り 200', async ({ data }) => {
    const mutationFn = mutationFnOf<PatchInventoryMutationVariables, Awaited<ReturnType<typeof patchInventory>>>(
      getPatchInventoryMutationOptions({ axios: axiosOptions() }),
    )
    const response = await mutationFn({ productCode: 'A001', data: data as PatchInventoryMutationVariables['data'] })
    expect(response.status).toBe(200)
    expect(response.config.method).toBe('patch')
    expect(JSON.parse(response.config.data as string)).toEqual(data)
    expect(PatchInventoryResponse.safeParse(response.data).success).toBe(true)
  })

  it.each([
    { name: '空オブジェクト', body: {} },
    { name: 'null の項目', body: { quantity: null } },
    { name: '本文が null', body: null },
    { name: '未知のキー', body: { quantity: 1, memo: 'x' } },
    { name: '商品コードの変更', body: { productCode: 'Z999' } },
    { name: '負の数量', body: { quantity: -1 } },
  ])('$name は Prism が 422 で拒否する', async ({ body }) => {
    const invalid = body as unknown as Parameters<typeof patchInventory>[1]
    expect(await statusOf(patchInventory('A001', invalid, axiosOptions()))).toBe(422)
  })

  it('生成 Zod も同じ本文を判定する（anyOf の併記で空オブジェクトも拒否）', () => {
    expect(PatchInventoryBody.safeParse({ quantity: 75 }).success).toBe(true)
    expect(PatchInventoryBody.safeParse({ productName: 'x' }).success).toBe(true)
    expect(PatchInventoryBody.safeParse({ productName: 'x', quantity: 0 }).success).toBe(true)
    expect(PatchInventoryBody.safeParse({}).success).toBe(false)
    expect(PatchInventoryBody.safeParse(null).success).toBe(false)
    expect(PatchInventoryBody.safeParse({ quantity: null }).success).toBe(false)
    expect(PatchInventoryBody.safeParse({ quantity: 1, memo: 'x' }).success).toBe(false)
    expect(PatchInventoryBody.safeParse({ productCode: 'Z999' }).success).toBe(false)
    expect(PatchInventoryBody.safeParse({ quantity: -1 }).success).toBe(false)
  })

  it('存在しない商品は 404（Prefer で選択）', async () => {
    expect(await statusOf(patchInventory('A001', { quantity: 1 }, prefer('code=404')))).toBe(404)
  })

  it('生成された usePatchInventory（useMutation）からも部分送信できる', async () => {
    let mutation!: ReturnType<typeof usePatchInventory>
    const app = createApp(
      defineComponent({
        setup() {
          mutation = usePatchInventory({ axios: axiosOptions() })
          return () => null
        },
      }),
    )
    app.use(VueQueryPlugin, { queryClient: createAppQueryClient() })
    app.mount(document.createElement('div'))
    const response = await mutation.mutateAsync({ productCode: 'A001', data: { quantity: 75 } })
    expect(response.status).toBe(200)
    expect(JSON.parse(response.config.data as string)).toEqual({ quantity: 75 })
    expect(mutation.isSuccess.value).toBe(true)
    app.unmount()
  })
})

describe('パス値のエンコード', () => {
  it.each(['A/1', 'A#1', 'A?1', 'A 1%'])('商品コード %s は1つのパスセグメントとして送られる', async (code) => {
    const encoded = `/api/inventory/${encodeURIComponent(code)}`
    const patched = await patchInventory(code, { quantity: 1 }, axiosOptions())
    expect(patched.status).toBe(200)
    expect(patched.config.url).toBe(encoded)
    const replaced = await replaceInventory(code, { productName: 'x', quantity: 1 }, axiosOptions())
    expect(replaced.config.url).toBe(encoded)
    const deleted = await deleteInventory(code, axiosOptions())
    expect(deleted.status).toBe(204)
    expect(deleted.config.url).toBe(encoded)
  })
})

describe('単独の "." と ".." の除外', () => {
  const writePathSchemas = { PATCH: PatchInventoryParams, PUT: ReplaceInventoryParams, DELETE: DeleteInventoryParams }

  it.each(['.', '..'])('新規登録の商品コード %s は Prism が 422、生成 Zod も拒否する', async (code) => {
    const body = { productCode: code, productName: 'x', quantity: 1 }
    expect(await statusOf(createInventory(body, axiosOptions()))).toBe(422)
    expect(CreateInventoryBody.safeParse(body).success).toBe(false)
    for (const schema of Object.values(writePathSchemas)) {
      expect(schema.safeParse({ productCode: code }).success).toBe(false)
    }
  })

  it.each(['...', '.A', 'A.'])('ドットを含む通常の値 %s は許可する', async (code) => {
    expect((await createInventory({ productCode: code, productName: 'x', quantity: 1 }, axiosOptions())).status).toBe(201)
    for (const schema of Object.values(writePathSchemas)) {
      expect(schema.safeParse({ productCode: code }).success).toBe(true)
    }
    expect((await patchInventory(code, { quantity: 1 }, axiosOptions())).status).toBe(200)
  })

  it('既存の検索クエリは従来の制約のまま（"." も検索できる）', async () => {
    expect(ListInventoryQueryParams.safeParse({ productCode: '.' }).success).toBe(true)
    preferResponses('.', 'example=empty')
    await expect(listInventory({ productCode: '.' })).resolves.toEqual({ items: [] })
  })
})

describe('DELETE /api/inventory/{productCode}', () => {
  it('204 で本文なし、存在しない商品は 404', async () => {
    const response = await deleteInventory('A001', axiosOptions())
    expect(response.status).toBe(204)
    expect(response.data).toBe('')
    expect(await statusOf(deleteInventory('A001', prefer('code=404')))).toBe(404)
  })
})

describe('Prism の固定応答', () => {
  it('書き込み後も GET の結果は変わらない（状態を持たない）', async () => {
    await patchInventory('A001', { quantity: 75 }, axiosOptions())
    await deleteInventory('A001', axiosOptions())
    preferResponses('A001', 'example=normal')
    const after = await listInventory({ productCode: 'A001' })
    expect(after.items.map((i) => i.quantity)).toEqual([120, 45])
  })
})
