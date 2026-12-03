import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      globalSetup: ['./tests/prismGlobalSetup.ts'],
      setupFiles: ['./tests/setup.ts'],
      server: { deps: { inline: ['vuetify'] } },
      // Prism 1プロセスを共有するため、テストファイルを直列に実行する。
      fileParallelism: false,
      testTimeout: 15_000,
    },
  }),
)
