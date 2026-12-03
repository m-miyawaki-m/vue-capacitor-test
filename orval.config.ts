import { defineConfig } from 'orval'

export default defineConfig({
  inventoryClient: {
    input: './open.yaml',
    output: {
      mode: 'split',
      client: 'vue-query',
      httpClient: 'axios',
      target: './src/api/generated/client/inventory.ts',
      schemas: './src/api/generated/client/models',
      clean: true,
      // パス値（商品コード）を encodeURIComponent してから URL に埋め込む。
      urlEncodeParameters: true,
      override: {
        operations: {
          listInventory: {
            mutator: {
              path: './src/api/inventoryMutator.ts',
              name: 'listInventoryMutator',
            },
          },
        },
      },
    },
  },
  inventoryZod: {
    input: './open.yaml',
    output: {
      client: 'zod',
      mode: 'single',
      target: './src/api/generated/zod/inventory.zod.ts',
      // additionalProperties: false の要求本文を未知キー拒否（strict）で生成する。応答は従来どおり未知キーを除去する。
      override: { zod: { strict: { body: true } } },
    },
  },
})
