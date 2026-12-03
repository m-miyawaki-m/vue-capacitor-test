import { afterEach, beforeAll, beforeEach, inject, vi } from 'vitest'
import { installApiTestHarness, resetApiTestHarness } from './support/apiHarness'

// jsdom にない API を Vuetify 用に補う。
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
// v-dialog（オーバーレイの位置計算）が参照する visualViewport を補う。
if (!('visualViewport' in globalThis)) {
  Object.defineProperty(globalThis, 'visualViewport', {
    configurable: true,
    value: Object.assign(new EventTarget(), { width: 1024, height: 768, offsetLeft: 0, offsetTop: 0, scale: 1 }),
  })
}

beforeAll(() => {
  installApiTestHarness(inject('prismBaseUrl'))
})

beforeEach(() => {
  resetApiTestHarness()
  // 開発時ログはテスト出力に出さず、呼び出し記録だけ残す（tests/searchLog.test.ts で検証）。
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  resetApiTestHarness()
  document.body.innerHTML = ''
})
