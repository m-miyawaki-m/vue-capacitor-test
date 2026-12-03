import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { VueQueryPlugin, type QueryClient } from '@tanstack/vue-query'
import { createMemoryHistory } from 'vue-router'
import { vi } from 'vitest'
import App from '@/App.vue'
import { createAppQueryClient } from '@/api/queryClient'
import { createAppVuetify } from '@/plugins/vuetify'
import { createAppRouter } from '@/router'

/** テストごとに Pinia・QueryClient・ルーターを新規作成してアプリ全体をマウントする。 */
export async function mountApp(path: string, options: { queryClient?: QueryClient } = {}) {
  const pinia: Pinia = createPinia()
  setActivePinia(pinia)
  const queryClient = options.queryClient ?? createAppQueryClient()
  const router = createAppRouter(createMemoryHistory())
  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router, createAppVuetify(), [VueQueryPlugin, { queryClient }]],
    },
  })
  await flushPromises()

  const input = () => wrapper.get('[data-testid="product-code"] input')
  const button = () => wrapper.get('button[data-testid="search"]')

  async function typeCode(value: string) {
    await input().setValue(value)
    await flushPromises()
  }

  async function submit() {
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  async function search(value: string) {
    await typeCode(value)
    await submit()
    await settle()
  }

  /** 通信と再描画が落ち着くまで待つ（Prism への実通信を含む）。 */
  async function settle() {
    await vi.waitFor(
      () => {
        if (wrapper.find('[data-testid="loading"]').exists()) throw new Error('still loading')
      },
      { timeout: 10_000, interval: 20 },
    )
    await flushPromises()
  }

  async function navigate(to: string) {
    await router.push(to)
    await flushPromises()
  }

  const quantities = () => wrapper.findAll('[data-testid="quantity"]').map((w) => w.text())
  const errorText = () => (wrapper.find('[data-testid="error"]').exists() ? wrapper.get('[data-testid="error"]').text() : null)

  return { wrapper, pinia, queryClient, router, input, button, typeCode, submit, search, settle, navigate, quantities, errorText }
}
