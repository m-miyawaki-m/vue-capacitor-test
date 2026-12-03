import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import App from './App.vue'
import { createAppQueryClient } from './api/queryClient'
import { createAppVuetify } from './plugins/vuetify'
import { createAppRouter } from './router'

createApp(App)
  .use(createPinia())
  .use(createAppRouter())
  .use(createAppVuetify())
  .use(VueQueryPlugin, { queryClient: createAppQueryClient() })
  .mount('#app')
