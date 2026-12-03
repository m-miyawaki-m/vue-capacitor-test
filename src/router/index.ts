import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'
import InventoryPiniaPage from '@/pages/InventoryPiniaPage.vue'
import InventoryQueryPage from '@/pages/InventoryQueryPage.vue'

export const routes = [
  { path: '/', redirect: '/inventory' },
  { path: '/inventory', name: 'inventory', component: InventoryPiniaPage },
  { path: '/inventory-query', name: 'inventory-query', component: InventoryQueryPage },
]

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  return createRouter({ history, routes })
}
