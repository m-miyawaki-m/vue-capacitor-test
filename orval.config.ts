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
    },
  },
})
