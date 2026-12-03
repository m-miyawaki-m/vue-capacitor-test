<template>
  <v-app>
    <v-app-bar density="compact" title="検索・状態管理 PoC">
      <v-btn to="/inventory" data-testid="nav-pinia">Pinia 単独版</v-btn>
      <v-btn to="/inventory-query" data-testid="nav-query">Vue Query 併用版</v-btn>
    </v-app-bar>
    <v-main>
      <v-container>
        <router-view />
      </v-container>
    </v-main>
  </v-app>
</template>
