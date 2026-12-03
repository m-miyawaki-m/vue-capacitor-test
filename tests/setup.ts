import { afterEach, beforeAll, beforeEach, inject } from 'vitest'
import { installApiTestHarness, resetApiTestHarness } from './support/apiHarness'

// jsdom にない API を Vuetify 用に補う。
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver

beforeAll(() => {
  installApiTestHarness(inject('prismBaseUrl'))
})

beforeEach(() => {
  resetApiTestHarness()
})

afterEach(() => {
  resetApiTestHarness()
  document.body.innerHTML = ''
})
